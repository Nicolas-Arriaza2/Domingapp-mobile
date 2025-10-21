import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TicketStatus, ActivityType, PriceType } from '@prisma/client';
import { TicketCheckoutDto } from './dto/ticket-checkout.dto';
import { MpService } from '../payments/mp.service';
import { AnalyticsService } from '../analytics/analytics.service';

@Injectable()
export class TicketsService {
  constructor(
    private prisma: PrismaService,
    private mp: MpService,
    private analytics: AnalyticsService,
  ) {}

  async checkout(userId: string, dto: TicketCheckoutDto) {
    // 1) Validar actividad
    const activity = await this.prisma.activity.findUnique({
      where: { id: dto.activityId },
      select: {
        id: true,
        title: true,
        type: true,
        priceType: true,
        priceAmount: true,
        capacity: true,
        startAt: true,
      },
    });
    if (!activity) throw new NotFoundException('Activity not found');

    // Solo PARTY pagada
    if (activity.type !== ActivityType.PARTY) {
      throw new BadRequestException('Only PARTY tickets can be purchased');
    }
    if (activity.priceType === PriceType.FREE || !activity.priceAmount) {
      throw new BadRequestException('This activity is free or has no price configured');
    }

    // Capacidad
    if (typeof activity.capacity === 'number') {
      const confirmed = await this.prisma.ticket.count({
        where: { activityId: activity.id, status: TicketStatus.PAID },
      });
      if (confirmed >= activity.capacity) {
        throw new BadRequestException('No seats available');
      }
    }

    // 2) Buscar ticket existente
    const existing = await this.prisma.ticket.findUnique({
      where: { userId_activityId: { userId, activityId: activity.id } },
      select: { id: true, status: true },
    });

    // 3) Si ya está PAID, no duplicar
    if (existing && existing.status === TicketStatus.PAID) {
      throw new BadRequestException('You already have a paid ticket for this activity');
    }

    // 4) Upsert PENDING
    const ticket = existing
      ? existing
      : await this.prisma.ticket.create({
          data: {
            userId,
            activityId: activity.id,
            status: TicketStatus.PENDING,
            provider: 'MP',
          },
          select: { id: true, status: true },
        });

    // analytics: checkout_started (ticket)
    await this.analytics.track('checkout_started', userId, {
      kind: 'ticket',
      ticketId: ticket.id,
      activityId: activity.id,
      amount: activity.priceAmount ?? 0,
    });

    // 5) Crear preferencia real en MP
    const pref = await this.mp.createPreference({
      title: `Entrada ${activity.title}`,
      quantity: 1,
      unit_price: activity.priceAmount!,
      metadata: {
        kind: 'ticket',
        ticketId: ticket.id,
        userId,
        activityId: activity.id,
      },
    });

    // 6) Guardar referencia de preferencia
    await this.prisma.ticket.update({
      where: { id: ticket.id },
      data: { provider: 'MP', providerRef: pref.id },
    });

    return { init_point: pref.init_point, ticketId: ticket.id };
  }

  async confirm(userId: string, ticketId: string) {
    // Confirm manual (fallback)
    const t = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      select: { id: true, userId: true, status: true },
    });
    if (!t) throw new NotFoundException('Ticket not found');
    if (t.userId !== userId) throw new ForbiddenException('Not your ticket');

    if (t.status === TicketStatus.PAID) {
      return { ticketId: t.id, status: t.status };
    }

    const upd = await this.prisma.ticket.update({
      where: { id: t.id },
      data: { status: TicketStatus.PAID },
      select: { id: true, status: true },
    });

    // analytics: payment_succeeded (manual confirm)
    await this.analytics.track('payment_succeeded', userId, {
      kind: 'ticket',
      ticketId: t.id,
      via: 'manual_confirm',
    });

    return { ticketId: upd.id, status: upd.status };
  }

  async listMine(userId: string) {
    const items = await this.prisma.ticket.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        status: true,
        createdAt: true,
        provider: true,
        providerRef: true,
        activity: {
          select: {
            id: true,
            title: true,
            type: true,
            startAt: true,
            endAt: true,
            location: true,
            priceType: true,
            priceAmount: true,
          },
        },
      },
    });
    return { items };
  }
}
