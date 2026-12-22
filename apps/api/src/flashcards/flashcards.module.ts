import { FlashcardDecksController } from './flashcard-decks.controller.js';
import { FlashcardDecksService } from './flashcard-decks.service.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { FlashcardsController } from './flashcards.controller.js';
import { FlashcardsService } from './flashcards.service.js';
@Module({ imports: [PrismaModule], controllers: [FlashcardsController, FlashcardDecksController], providers: [FlashcardsService, FlashcardDecksService] })
export class FlashcardsModule {}
