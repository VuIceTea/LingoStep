import { requireDelivery } from './chat-safety.service.js';
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { MessagesService, changed, visiblePair } from './messages.service.js';
import { MessageFilesService } from './message-files.service.js';
import type { MessageAction } from './dto/messages.dto.js';

@Injectable()
export class MessageActionsService {
  constructor(
    private db: PrismaService,
    private messages: MessagesService,
    private files: MessageFilesService,
  ) {}
  async apply(me: string, peer: string, input: MessageAction) {
    const key = await this.db.$transaction(async (tx) => {
      const where = {
        id: BigInt(input.id),
        OR: visiblePair(me, peer),
        ...(input.action === 'hide' ? {} : { recalled_at: null }),
      };
      const row = await tx.directMessage.findFirst({
        where,
        select: { sender_id: true, file_key: true },
      });
      if (!row) throw new NotFoundException();
      const own = row.sender_id === me;
      if (input.action === 'recall' && !own) throw new NotFoundException();
      if (input.action === 'react' || input.action === 'pin') {
        await this.messages.peer(tx, me, peer);
        await this.messages.peer(tx, peer, me);
        await requireDelivery(tx, me, peer);
      }
      const data =
        input.action === 'pin'
          ? { pinned_at: input.active ? new Date() : null }
          : input.action === 'hide'
            ? own
              ? { sender_hidden: true }
              : { recipient_hidden: true }
            : input.action === 'react'
              ? own
                ? { sender_reaction: input.emoji }
                : { recipient_reaction: input.emoji }
              : {
                  pinned_at: null,
                  recalled_at: new Date(),
                  body: null,
                  lesson_id: null,
                  reply_id: null,
                  file_key: null,
                  file_name: null,
                  file_type: null,
                  file_size: null,
                  duration_ms: null,
                  sender_reaction: null,
                  recipient_reaction: null,
                };
      const updated = await tx.directMessage.updateMany({ where, data });
      if (!updated.count) throw new NotFoundException();
      if (input.action === 'hide')
        await tx.$executeRaw`SELECT pg_notify('lingostep_messages',${me})`;
      else await changed(tx, me, peer);
      return input.action === 'recall' ? row.file_key : null;
    });
    if (key) await this.files.removeFile(key);
    return { ok: true };
  }
}
