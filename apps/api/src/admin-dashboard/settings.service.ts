import {
  Injectable,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import sharp from 'sharp';
import { PrismaService } from '../prisma/prisma.service.js';
import type { SiteInput } from './dto/settings.dto.js';
@Injectable()
export class SettingsService {
  constructor(private db: PrismaService) {}
  async read() {
    const row = await this.db.websiteSettings.findUnique({ where: { id: 1 } });
    return row
      ? { ...(row.settings as object), revision: row.revision }
      : { revision: 0 };
  }
  async save({ revision, ...settings }: SiteInput) {
    if (
      settings.logo &&
      settings.logo !== ((await this.read()) as Partial<SiteInput>).logo
    ) {
      try {
        const image = sharp(
          Buffer.from(settings.logo.split(',')[1], 'base64'),
          { limitInputPixels: 512 * 512 },
        );
        if ((await image.metadata()).format !== 'webp') throw Error();
        const bytes = await image
          .resize(256, 256, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 90 })
          .toBuffer();
        if (bytes.length > 60000) throw Error();
        settings.logo = 'data:image/webp;base64,' + bytes.toString('base64');
      } catch {
        throw new BadRequestException('Logo không hợp lệ');
      }
    }
    const result = revision
      ? await this.db.websiteSettings.updateMany({
          where: { id: 1, revision },
          data: { settings, revision: { increment: 1 } },
        })
      : await this.db.websiteSettings.createMany({
          data: [{ id: 1, settings }],
          skipDuplicates: true,
        });
    if (!result.count) throw new ConflictException();
    return { ...settings, revision: revision + 1 };
  }
}
