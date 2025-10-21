// src/people/people.service.ts
import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, SwipeValue, NotificationType } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';

type GetFeedArgs = { userId: string; cursor: string | null; limit: number };

@Injectable()
export class PeopleService {
  // ventana de exclusión de vistos; la seguimos usando, pero ahora
  // "seen" solo se crea cuando hay swipe.
  private readonly SEEN_WINDOW_HOURS = 48;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notif: NotificationsService,
  ) {}

  async getFeed({ userId, cursor, limit }: GetFeedArgs) {
    const seenSince = new Date(Date.now() - this.SEEN_WINDOW_HOURS * 60 * 60 * 1000);

    // Excluimos lo "visto" recientemente (que ahora significa: swipes recientes)
    const seenRows = await this.prisma.seen.findMany({
      where: { userId, seenAt: { gte: seenSince } },
      select: { seenUserId: true },
    });
    const excludeIds = new Set<string>(seenRows.map((r) => r.seenUserId));
    excludeIds.add(userId); // no te muestres a ti mismo

    // Cursor simple por id asc
    const where: Prisma.UserWhereInput = { id: { notIn: Array.from(excludeIds) } };
    if (cursor) {
      Object.assign(where, { id: { gt: cursor, notIn: Array.from(excludeIds) } as any });
    }

    const items = await this.prisma.user.findMany({
      where,
      orderBy: { id: 'asc' },
      take: limit,
      select: {
        id: true,
        profile: {
          select: {
            name: true,
            bio: true,
            gender: true,
            birthdate: true,
            photos: {
              orderBy: { sortOrder: 'asc' },
              take: 3,
              select: { id: true, url: true, sortOrder: true },
            },
          },
        },
      },
    });

    // 🔴 OJO: ya NO marcamos seen aquí.
    // (Antes: createMany(...) con items -> { userId, seenUserId })

    const nextCursor = items.length === limit ? items[items.length - 1].id : null;
    return { items, nextCursor };
  }

  async likeOrDislike(fromUserId: string, toUserId: string, isLike: boolean) {
    if (fromUserId === toUserId) throw new BadRequestException('No puedes hacer swipe sobre ti');
    const value = isLike ? SwipeValue.LIKE : SwipeValue.DISLIKE;

    return this.prisma.$transaction(async (tx) => {
      // Idempotencia del like/dislike
      await tx.like.upsert({
        where: { fromUserId_toUserId: { fromUserId, toUserId } },
        update: { value },
        create: { fromUserId, toUserId, value },
      });

      // Registrar swipe (para poder undo)
      await tx.swipe.create({ data: { userId: fromUserId, targetId: toUserId, value } });

      // ✅ AHORA marcamos "seen" SOLO cuando hay swipe (LIKE o DISLIKE)
      await tx.seen.createMany({
        data: [{ userId: fromUserId, seenUserId: toUserId }],
        skipDuplicates: true,
      });

      // Notificación por LIKE
      if (isLike) {
        const dedupKey = `like:${toUserId}:${fromUserId}`;
        await this.notif.record(
          toUserId,
          NotificationType.LIKE_RECEIVED,
          dedupKey,
          { fromUserId },
        );
      }

      // Detectar match
      let match: { userId: string } | null = null;
      if (isLike) {
        const reciprocal = await tx.like.findUnique({
          where: { fromUserId_toUserId: { fromUserId: toUserId, toUserId: fromUserId } },
          select: { value: true },
        });
        if (reciprocal?.value === SwipeValue.LIKE) match = { userId: toUserId };
      }

      return { ok: true, match };
    });
  }

  async undoLastSwipe(userId: string) {
    const last = await this.prisma.swipe.findFirst({
      where: { userId, undoneAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!last) throw new NotFoundException('No hay swipe para deshacer');

    await this.prisma.$transaction(async (tx) => {
      // marcar swipe como deshecho
      await tx.swipe.update({ where: { id: last.id }, data: { undoneAt: new Date() } });

      // revierte efecto LIKE/DISLIKE (elimina el like si existía)
      const key = { fromUserId_toUserId: { fromUserId: userId, toUserId: last.targetId } };
      const exists = await tx.like.findUnique({ where: key, select: { fromUserId: true } });
      if (exists) await tx.like.delete({ where: key });

      // ✅ NUEVO: eliminar el "seen" para que pueda volver a salir
      await tx.seen.deleteMany({ where: { userId, seenUserId: last.targetId } });
    });
  }
}
