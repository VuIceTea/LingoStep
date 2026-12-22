import { createHash } from 'node:crypto';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { RegisterPushDeviceDto } from './dto/push-device.dto.js';

const publicFields = {
  id: true, installation_id: true, platform: true, provider: true,
  last_seen_at: true, created_at: true, updated_at: true, disabled_at: true,
} as const;
@Injectable()
export class PushDevicesService {
  constructor(private readonly prisma: PrismaService) {}
  async register(userId: string, dto: RegisterPushDeviceDto) {
    const provider = dto.platform === 'web' ? 'web_push' : 'expo';
    const destination = dto.platform === 'web'
      ? { endpoint: new URL(dto.subscription.endpoint).href, keys: dto.subscription.keys }
      : { token: dto.token };
    const address = 'endpoint' in destination ? destination.endpoint : destination.token;
    const hash = createHash('sha256').update(provider + ':' + address).digest('hex');
    const now = new Date();
    const data = { platform: dto.platform, provider, destination, destination_hash: hash, last_seen_at: now, updated_at: now, disabled_at: null };
    try {
      return await this.prisma.pushDevice.upsert({
        where: { user_id_installation_id: { user_id: userId, installation_id: dto.installationId } },
        create: { user_id: userId, installation_id: dto.installationId, ...data },
        update: data, select: publicFields,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        throw new ConflictException('Đích nhận đã đăng ký cho thiết bị khác. Hãy hủy đăng ký thiết bị cũ trước.');
      throw error;
    }
  }
  list(userId: string) {
    return this.prisma.pushDevice.findMany({ where: { user_id: userId }, select: publicFields,
      orderBy: [{ updated_at: 'desc' }, { id: 'desc' }] });
  }
  async unregister(userId: string, id: string) {
    const result = await this.prisma.pushDevice.deleteMany({ where: { id, user_id: userId } });
    if (!result.count) throw new NotFoundException('Không tìm thấy thiết bị.');
  }
}
