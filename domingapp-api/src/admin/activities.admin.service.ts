import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateActivityDto, UpdateActivityDto } from './dto/activity.dto';

@Injectable()
export class ActivitiesAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateActivityDto) {
    const data = {
      ...dto,
      startAt: new Date(dto.startAt),
      endAt: new Date(dto.endAt),
    };
    return this.prisma.activity.create({ data });
  }

  async update(id: string, dto: UpdateActivityDto) {
    // valida existencia
    const exists = await this.prisma.activity.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('Activity not found');

    // mapea fechas si vienen
    const data: any = { ...dto };
    if (dto.startAt) data.startAt = new Date(dto.startAt);
    if (dto.endAt) data.endAt = new Date(dto.endAt);

    return this.prisma.activity.update({ where: { id }, data });
  }
}
