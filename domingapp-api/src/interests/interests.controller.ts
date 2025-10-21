import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { PrismaService } from '../prisma/prisma.service';

@UseGuards(JwtAuthGuard)
@Controller('interests')
export class InterestsController {
  constructor(private prisma: PrismaService) {}

  @Get()
  list() {
    // ofrecidos primero
    return this.prisma.interest.findMany({
      orderBy: [{ isOffered: 'desc' }, { label: 'asc' }],
    });
  }
}
