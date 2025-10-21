import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ActivitiesService } from './activities.service';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { UserId } from '../users/user-id.decorator';
import { IsIn, IsISO8601, IsInt, IsOptional, Min } from 'class-validator';
import { Type } from 'class-transformer';

class ActivitiesListQueryDto {
  @IsOptional() @IsISO8601() from?: string; // ISO
  @IsOptional() @IsISO8601() to?: string;   // ISO
  @IsOptional() @IsIn(['WORKSHOP', 'PARTY']) type?: 'WORKSHOP' | 'PARTY';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) take?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
}

@UseGuards(JwtAuthGuard)
@Controller('activities')
export class ActivitiesController {
  constructor(private readonly activities: ActivitiesService) {}

  // US-020: listar por fecha y tipo (+ imageUrl)
  @Get()
  async list(@Query() q: ActivitiesListQueryDto) {
    const from = q.from ? new Date(q.from) : undefined;
    const to   = q.to   ? new Date(q.to)   : undefined;

    return this.activities.list({
      from,
      to,
      type: q.type,
      take: q.take ? Number(q.take) : undefined,
      skip: q.skip ? Number(q.skip) : undefined,
    });
  }

  // US-021: detalle de actividad (+ stats, + imageUrl)
  @Get(':id')
  async detail(@Param('id') id: string) {
    return this.activities.getByIdWithStats(id);
  }

  // US-022: compat social
  @Get(':id/compat')
  async compat(@UserId() me: string, @Param('id') id: string) {
    return this.activities.getCompatibilityCounts(id, me);
  }

  @Get(':id/stats/likes')
  async likeStats(
    @UserId() me: string,
    @Param('id') id: string,
    @Query('samples') samples?: string,
  ) {
    const includeSamples = samples === '1' || samples === 'true';
    return this.activities.getLikeStats(id, me, { includeSamples });
  }
}
