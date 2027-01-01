import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
  type OnModuleDestroy,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Server, IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { Client } from 'pg';
import { WebSocket, WebSocketServer } from 'ws';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { PrismaService } from '../prisma/prisma.service.js';

type Ticket = { admin:boolean; userId: string; sessionKey: string; until: number };

@Injectable()
export class NotificationLiveService implements OnModuleDestroy {
  private readonly logger = new Logger(NotificationLiveService.name);
  private readonly tickets = new Map<string, Ticket>();
  private readonly sockets = new Map<WebSocket, Ticket>();
  private readonly waiting = new Set<WebSocket>();
  private readonly wss = new WebSocketServer({
    noServer: true,
    maxPayload: 128,
    perMessageDeflate: false,
  });
  private server?: Server;
  private origins: string[] = [];
  private db?: Client;
  private retry?: NodeJS.Timeout;
  private interval?: NodeJS.Timeout;
  private checking = false;

  constructor(private readonly prisma: PrismaService) {}

  onlineIds(){
    return new Set(Array.from(this.sockets.values(),t=>t.userId))
  }

  issue(user: CurrentAccount,admin=false) {
    if (!user.sessionKey) throw new UnauthorizedException();
    if (this.tickets.size >= 10000) throw new ServiceUnavailableException();
    const ticket = randomUUID();
    this.tickets.set(ticket, {
      admin,userId: user.id,
      sessionKey: user.sessionKey,
      until: Date.now() + 15000,
    });
    return { ticket };
  }

  attach(server: Server, origins: string[]) {
    this.server = server;
    this.origins = origins;
    server.on('upgrade', this.upgrade);
    this.interval = setInterval(() => this.heartbeat(), 30000);
    this.listen();
  }

  private readonly upgrade = (
    req: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ) => {
    if (
      req.url !== '/api/v1/notifications/live' ||
      !req.headers.origin ||
      !this.origins.includes(req.headers.origin)
    ) {
      socket.destroy();
      return;
    }
    this.wss.handleUpgrade(req, socket, head, (ws) => {
      const timeout = setTimeout(() => ws.terminate(), 5000);
      ws.on('error', () => ws.terminate());
      ws.on('close', () => {
        clearTimeout(timeout);
        this.sockets.delete(ws);
        this.waiting.delete(ws);
      });
      ws.on('pong', () => this.waiting.delete(ws));
      ws.on('message', (data, binary) => {
        const key = data.toString();
        const ticket = this.tickets.get(key);
        if (
          binary ||
          this.sockets.has(ws) ||
          !ticket ||
          ticket.until <= Date.now()
        ) {
          ws.close(1008);
          return;
        }
        this.tickets.delete(key);
        clearTimeout(timeout);
        this.sockets.set(ws, ticket);
        ws.send('ready');
      });
    });
  };

  private notify(userId?: string, message = 'changed') {
    for (const [ws, client] of this.sockets) {
      if (
        (!client.admin||message==='support'||message==='changed')&&
        (!userId || userId === client.userId) &&
        ws.readyState === WebSocket.OPEN
      )
        ws.send(message);
    }
  }

  private listen() {
    const db = new Client({
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 5000,
      keepAlive: true,
    });
    this.db = db;
    const lost = () => {
      if (this.db !== db) return;
      this.db = undefined;
      void db.end().catch(() => {});
      this.logger.warn('Mất kết nối cập nhật thông báo. Đang thử lại.');
      this.retry = setTimeout(() => this.listen(), 3000);
    };
    db.on('error', lost);
    db.on('end', lost);
    db.on('notification', (msg) => {
      if(!msg.payload)return
      if(msg.channel==='lingostep_messages'){
        const [user,...signal]=msg.payload.split(':')
        if(user)this.notify(user,signal.length?signal.join(':'):'messages-changed')
        return
      }
      this.notify(msg.payload,msg.channel==='lingostep_feed'?'feed-changed':'changed')
    });
    void db
      .connect()
      .then(() => db.query('LISTEN lingostep_notifications'))
      .then(() => db.query('LISTEN lingostep_feed'))
      .then(() => db.query('LISTEN lingostep_messages'))
      .then(() => {
        this.notify();
        this.notify(undefined, 'feed-changed');
        this.notify(undefined, 'messages-changed');
      })
      .catch(lost);
  }

  private async heartbeat() {
    for (const [key, t] of this.tickets)
      if (t.until <= Date.now()) this.tickets.delete(key);
    for (const ws of this.sockets.keys()) {
      if (this.waiting.has(ws)) {
        ws.terminate();
        continue;
      }
      if (ws.readyState === WebSocket.OPEN) {
        this.waiting.add(ws);
        ws.ping();
      }
    }
    if (this.checking || !this.sockets.size) return;
    this.checking = true;
    const clients = [...this.sockets];
    try {
      const sessions = await this.prisma.session.findMany({
        where: {
          session_key: {
            in: [...new Set(clients.map(([, t]) => t.sessionKey))],
          },
          revoked_at: null,
          expires_at: { gt: new Date() },
          user: { status: 'active' },
        },
        select: { session_key: true,user:{select:{roles:{select:{role:true}}}} },
      });
      const active = new Map(sessions.map(s=>[s.session_key,s.user.roles.map(x=>x.role)]));
      for (const [ws, t] of clients)
        if (!active.get(t.sessionKey)?.includes(t.admin?'admin':'student')) ws.close(1008);
    } catch {
      for (const [ws] of clients) ws.close(1011);
    } finally {
      this.checking = false;
    }
  }

  async onModuleDestroy() {
    this.server?.off('upgrade', this.upgrade);
    clearTimeout(this.retry);
    clearInterval(this.interval);
    for (const ws of this.wss.clients) ws.terminate();
    this.wss.close();
    this.tickets.clear();
    const db = this.db;
    this.db = undefined;
    await db?.end().catch(() => {});
  }
}
