import { FlashcardDecksController } from './flashcard-decks.controller.js';
import { FlashcardDecksService } from './flashcard-decks.service.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { FlashcardsController } from './flashcards.controller.js';
import { FlashcardsService } from './flashcards.service.js';
import {PracticeController} from './practice.controller.js';
import {PracticeService} from './practice.service.js';
import {GoalController} from './goal.controller.js';
import {GoalService} from './goal.service.js';
@Module({ imports: [PrismaModule], controllers: [GoalController, PracticeController, FlashcardsController, FlashcardDecksController], providers: [GoalService, PracticeService, FlashcardsService, FlashcardDecksService] })
export class FlashcardsModule {}
