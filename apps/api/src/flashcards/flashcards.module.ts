import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { FlashcardsController } from './flashcards.controller.js';
import { FlashcardsService } from './flashcards.service.js';
@Module({ imports: [PrismaModule], controllers: [FlashcardsController], providers: [FlashcardsService] })
export class FlashcardsModule {}
