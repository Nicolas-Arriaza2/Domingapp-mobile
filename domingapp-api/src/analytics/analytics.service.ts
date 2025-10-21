import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async track(
    name: string,
    userId?: string | null,
    props?: Record<string, any>,
  ) {
    await this.prisma.analyticsEvent.create({
      data: {
        name,
        userId: userId ?? null,
        props: props ?? {},
      },
    });

    this.logger.log(`[analytics] ${name} ${props ? JSON.stringify(props) : ''}`);
  }
}
