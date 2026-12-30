import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  StreamableFile,
  NotFoundException,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { MediaStorageService } from '../media/media-storage.service.js';
import { isReadyMedia } from '../media/media-link.js';
import { PrismaService } from '../prisma/prisma.service.js';
@ApiBearerAuth()
@ApiTags('Flashcard Decks')
@Roles(Role.STUDENT, Role.ADMIN)
@Controller('flashcard-media')
export class FlashcardMediaController {
  constructor(
    private db: PrismaService,
    private storage: MediaStorageService,
  ) {}
  @Get(':id')
  @ApiOperation({ summary: 'Ảnh và audio của bộ thẻ đã xuất bản hoặc đã lưu' })
  async media(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: CurrentAccount,
  ) {
    const user_id = user.id;
    const m = await this.db.mediaAsset.findFirst({
      where: {
        id,
        kind: { in: ['image', 'audio'] },
        ...(!user.roles.includes(Role.ADMIN) && {
          OR: [
            { templateCovers: { some: { published: true } } },
            { templateImages: { some: { deck: { published: true } } } },
            { templateAudio: { some: { deck: { published: true } } } },
            { deckCovers: { some: { user_id } } },
            { cardImages: { some: { user_id } } },
            { cardAudio: { some: { user_id } } },
          ],
        }),
      },
    });
    if (!m || !isReadyMedia(m)) throw new NotFoundException();
    return new StreamableFile(await this.storage.readPrivate(m.object_key), {
      type: m.mime_type,
    });
  }
}
