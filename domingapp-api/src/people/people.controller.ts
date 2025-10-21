// src/people/people.controller.ts
import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { PeopleService } from './people.service';
import { FeedQueryDto } from './dto/feed.query.dto';
import { LikeDto, LikeValueDto } from './dto/like.dto';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { UserId } from '../users/user-id.decorator';

@Controller('people')
@UseGuards(JwtAuthGuard)
export class PeopleController {
  constructor(private readonly people: PeopleService) {}

  @Get('feed')
  async feed(@UserId() userId: string, @Query() q: FeedQueryDto) {
    return this.people.getFeed({
      userId,
      limit: q.limit ?? 20,
      cursor: q.cursor ?? null,
    });
  }

  @Post('like')
  async like(@UserId() userId: string, @Body() dto: LikeDto) {
    const isLike = dto.value === LikeValueDto.LIKE;
    return this.people.likeOrDislike(userId, dto.toUserId, isLike);
  }

  @Post('undo')
  async undo(@UserId() userId: string) {
    await this.people.undoLastSwipe(userId);
    return { ok: true };
  }
}
