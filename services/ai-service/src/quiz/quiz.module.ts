import { Module } from '@nestjs/common';
import { QuizController, InternalQuizController } from './quiz.controller';
import { QuizService } from './quiz.service';

@Module({
  controllers: [QuizController, InternalQuizController],
  providers: [QuizService],
})
export class QuizModule {}
