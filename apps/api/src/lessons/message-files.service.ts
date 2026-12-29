import {
  Injectable,
  NotFoundException,
  Logger,
  StreamableFile,
} from '@nestjs/common';
import { requireDelivery } from './chat-safety.service.js';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { mkdir, writeFile, unlink, readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { MediaStorageService } from '../media/media-storage.service.js';
import { replyTarget, changed, MessagesService } from './messages.service.js';
import { validateAttachment, type ChatUpload } from './dto/message-file.dto.js';
@Injectable()
export class MessageFilesService {
  constructor(
    private db: PrismaService,
    private messages: MessagesService,
    private storage: MediaStorageService,
  ) {}
  private localPath(key: string) {
    if (!/^local:[a-f0-9-]{36}$/.test(key)) throw new NotFoundException();
    return join(homedir(), '.lingostep', 'chat', key.slice(6));
  }
  async removeFile(key: string) {
    try {
      if (key.startsWith('local:')) await unlink(this.localPath(key));
      else await this.storage.deleteObject(key);
    } catch {
      Logger.warn('Không dọn được tệp đính kèm đã thu hồi.');
    }
  }
  async upload(me: string, peer: string, file?: ChatUpload, reply?: string) {
    await this.messages.peer(this.db, me, peer);
    await this.messages.peer(this.db, peer, me);
    await requireDelivery(this.db, me, peer);
    return this.store(file, async ({ key, name, type, size, duration }) =>
      this.db.$transaction(async (tx) => {
        await this.messages.peer(tx, me, peer);
        await this.messages.peer(tx, peer, me);
        const silent = await requireDelivery(tx, me, peer);
        const { id } = await tx.directMessage.create({
          data: {
            sender_id: me,
            recipient_id: peer,
            reply_id: await replyTarget(tx, me, peer, reply),
            file_key: key,
            file_name: name,
            file_type: type,
            file_size: size,
            duration_ms: duration,
          },
          select: { id: true },
        });
        await changed(
          tx,
          me,
          silent ? peer : [peer, 'incoming', me, id].join(':'),
        );
        return { id: String(id) };
      }),
    );
  }
  async store(
    file: ChatUpload | undefined,
    save: (metadata: {
      key: string;
      name: string;
      type: string;
      size: number;
      duration: number | null | undefined;
    }) => Promise<{ id: string }>,
  ) {
    const { body, name, type, duration } = await validateAttachment(file);
    const local =
      process.env.CHAT_FILE_STORAGE === 'local' &&
      process.env.NODE_ENV !== 'production';
    const key = (local ? 'local:' : 'private/messages/') + randomUUID();
    if (local) {
      await mkdir(join(homedir(), '.lingostep', 'chat'), {
        recursive: true,
        mode: 0o700,
      });
      await writeFile(this.localPath(key), body, { flag: 'wx', mode: 0o600 });
    } else await this.storage.putObject(key, body, 'application/octet-stream');
    try {
      return await save({ key, name, type, size: body.length, duration });
    } catch (error) {
      await (
        local ? unlink(this.localPath(key)) : this.storage.deleteObject(key)
      ).catch(() => Logger.warn('Không dọn được tệp tin nhắn chưa lưu.'));
      throw error;
    }
  }
  async download(me: string, id: string) {
    if (!/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n)
      throw new NotFoundException();
    const row = await this.db.directMessage.findFirst({
      where: {
        id: BigInt(id),
        recalled_at: null,
        OR: [
          { sender_id: me, sender_hidden: false },
          { recipient_id: me, recipient_hidden: false },
        ],
      },
    });
    if (!row?.file_key || !row.file_type || !row.file_name || !row.file_size)
      throw new NotFoundException();
    await this.messages.peer(
      this.db,
      me,
      row.sender_id === me ? row.recipient_id : row.sender_id,
    );
    return this.stream(row);
  }
  async stream(row: {
    file_key: string | null;
    file_type: string | null;
    file_name: string | null;
    file_size: number | null;
  }) {
    if (!row.file_key || !row.file_type || !row.file_name || !row.file_size)
      throw new NotFoundException();
    const inline = /^(image|audio)\//.test(row.file_type);
    const name = encodeURIComponent(row.file_name).replace(
      /['()*]/g,
      (c) => '%' + c.charCodeAt(0).toString(16),
    );
    const options = {
      type: inline ? row.file_type : 'application/octet-stream',
      length: row.file_size,
      disposition:
        (inline ? 'inline' : 'attachment') + "; filename*=UTF-8''" + name,
    };
    if (row.file_key.startsWith('local:')) {
      if (process.env.NODE_ENV === 'production') throw new NotFoundException();
      const data = await readFile(this.localPath(row.file_key)).catch(() => {
        throw new NotFoundException();
      });
      return new StreamableFile(data, options);
    }
    return new StreamableFile(
      await this.storage.readPrivate(row.file_key),
      options,
    );
  }
}
