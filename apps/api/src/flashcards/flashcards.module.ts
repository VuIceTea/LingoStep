import { AdminFlashcardsController } from './admin-flashcards.controller.js';
import { AdminFlashcardsService } from './admin-flashcards.service.js';
import { MediaModule } from '../media/media.module.js';
import { FlashcardMediaController } from './flashcard-media.controller.js';
import { FlashcardDecksController } from './flashcard-decks.controller.js';
import { FlashcardDecksService } from './flashcard-decks.service.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { FlashcardsController } from './flashcards.controller.js';
import { FlashcardsService } from './flashcards.service.js';
import { PracticeController } from './practice.controller.js';
import { PracticeService } from './practice.service.js';
import { GoalController } from './goal.controller.js';
import { GoalService } from './goal.service.js';
import { AchievementController } from './achievement.controller.js';
import { AchievementService } from './achievement.service.js';
import { LeaderboardController } from './leaderboard.controller.js';
import { LeaderboardService } from './leaderboard.service.js';
@Module({
  imports: [PrismaModule, MediaModule],
  controllers: [
    FlashcardMediaController,
    AdminFlashcardsController,
    LeaderboardController,
    AchievementController,
    GoalController,
    PracticeController,
    FlashcardsController,
    FlashcardDecksController,
  ],
  providers: [
    AdminFlashcardsService,
    LeaderboardService,
    AchievementService,
    GoalService,
    PracticeService,
    FlashcardsService,
    FlashcardDecksService,
  ],
})
export class FlashcardsModule {}
