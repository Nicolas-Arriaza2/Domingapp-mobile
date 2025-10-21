import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, SwipeValue, ActivityType, TicketStatus } from '@prisma/client';

type SampleUser = {
  id: string;
  name: string | null;
  photoUrl: string | null;
};

type RawGroupStats = {
  total: number;
  likedByMeCount: number;
  likedMeCount: number;
  mutualCount: number;
  sampleIds: {
    likedByMe: string[];
    likedMe: string[];
    mutual: string[];
  };
};

type FinalGroupStats = {
  total: number;
  likedByMe: number;
  likedMe: number;
  mutual: number;
  samples?: {
    likedByMe: SampleUser[];
    likedMe: SampleUser[];
    mutual: SampleUser[];
  };
};

const SAMPLE_LIMIT = 6;

@Injectable()
export class ActivitiesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * US-020: Lista de actividades con filtros por rango y tipo
   * Normaliza:
   *  - startAt/endAt  -> startsAt/endsAt
   *  - imageUrl       -> coverUrl
   *  - description    -> shortDescription (recorte)
   */
  async list(params: {
    from?: Date;
    to?: Date;
    type?: 'WORKSHOP' | 'PARTY';
    take?: number;
    skip?: number;
  } = {}) {
    const { from, to, type, take = 20, skip = 0 } = params;

    const where: Prisma.ActivityWhereInput = {};
    if (from || to) {
      where.startAt = {};
      if (from) (where.startAt as Prisma.DateTimeFilter).gte = from;
      if (to)   (where.startAt as Prisma.DateTimeFilter).lte = to;
    }
    if (type) {
      where.type = type as ActivityType;
    }

    const [rawItems, total] = await this.prisma.$transaction([
      this.prisma.activity.findMany({
        where,
        orderBy: { startAt: 'asc' },
        take,
        skip,
        select: {
          id: true,
          type: true,
          title: true,
          description: true,
          startAt: true,
          endAt: true,
          location: true,
          priceType: true,
          priceAmount: true,
          capacity: true,
          imageUrl: true, // 👈 importante
        },
      }),
      this.prisma.activity.count({ where }),
    ]);

    // 👇 normalización al shape que tu app ya usa
    const items = rawItems.map((a) => ({
      id: a.id,
      title: a.title,
      type: a.type,
      startsAt: a.startAt,       // antes startAt
      endsAt: a.endAt,           // antes endAt
      location: a.location,
      priceType: a.priceType,
      priceAmount: a.priceAmount,
      capacity: a.capacity,
      coverUrl: a.imageUrl ?? null, // antes imageUrl
      shortDescription: a.description
        ? a.description.slice(0, 160)
        : null,
    }));

    return { items, total };
  }

  /**
   * US-021: Detalle de actividad + stats; normaliza campos igual que en list()
   */
  async getByIdWithStats(id: string) {
    const a = await this.prisma.activity.findUnique({
      where: { id },
      select: {
        id: true,
        type: true,
        title: true,
        description: true,
        startAt: true,
        endAt: true,
        location: true,
        priceType: true,
        priceAmount: true,
        capacity: true,
        createdAt: true,
        imageUrl: true, // 👈
      },
    });
    if (!a) throw new NotFoundException('Actividad no encontrada');

    const ticketsConfirmed = await this.prisma.ticket.count({
      where: { activityId: id, status: 'PAID' },
    });

    const stats: {
      ticketsConfirmed: number;
      capacity?: number | null;
      available?: number;
    } = { ticketsConfirmed };

    if (typeof a.capacity === 'number') {
      stats.capacity = a.capacity;
      stats.available = Math.max(a.capacity - ticketsConfirmed, 0);
    }

    // normalizado
    const activity = {
      id: a.id,
      title: a.title,
      type: a.type,
      startsAt: a.startAt,
      endsAt: a.endAt,
      location: a.location,
      priceType: a.priceType,
      priceAmount: a.priceAmount,
      capacity: a.capacity,
      createdAt: a.createdAt,
      coverUrl: a.imageUrl ?? null,
      description: a.description,
    };

    return { activity, stats };
  }

  // ------------ métodos legacy opcionales ------------

  async getById(id: string) {
    const activity = await this.prisma.activity.findUnique({
      where: { id },
      include: {
        tickets: {
          select: { id: true, userId: true, status: true, createdAt: true },
        },
      },
    });
    if (!activity) throw new NotFoundException('Actividad no encontrada');
    return activity;
  }

  async getCompatibilityCounts(activityId: string, me: string) {
    const tickets = await this.prisma.ticket.findMany({
      where: { activityId, userId: { not: me } },
      select: { userId: true },
    });
    const userIds = tickets.map((t) => t.userId);

    if (userIds.length === 0) {
      return {
        you_like_count: 0,
        likes_you_count: 0,
        you_like_pct: 0,
        likes_you_pct: 0,
      };
    }

    const youLike = await this.prisma.like.count({
      where: { fromUserId: me, toUserId: { in: userIds }, value: SwipeValue.LIKE },
    });

    const likesYou = await this.prisma.like.count({
      where: { toUserId: me, fromUserId: { in: userIds }, value: SwipeValue.LIKE },
    });

    const total = userIds.length;
    return {
      you_like_count: youLike,
      likes_you_count: likesYou,
      you_like_pct: Math.round((youLike / total) * 100),
      likes_you_pct: Math.round((likesYou / total) * 100),
    };
  }

  async getCompatibility(activityId: string, me: string, limit = 20) {
    const myLikes = await this.prisma.like.findMany({
      where: { fromUserId: me, value: SwipeValue.LIKE },
      select: { toUserId: true },
    });

    const likesToMe = await this.prisma.like.findMany({
      where: { toUserId: me, value: SwipeValue.LIKE },
      select: { fromUserId: true },
    });

    const likedIds = new Set(myLikes.map((l) => l.toUserId));
    const likedMeIds = new Set(likesToMe.map((l) => l.fromUserId));

    const tickets = await this.prisma.ticket.findMany({
      where: { activityId, userId: { not: me } },
      select: { userId: true },
    });

    const scored = await Promise.all(
      tickets.map(async (t) => {
        const uid = t.userId;
        const mutual = likedIds.has(uid) && likedMeIds.has(uid);
        const score = mutual ? 50 : likedIds.has(uid) ? 20 : likedMeIds.has(uid) ? 10 : 0;

        const profile = await this.prisma.user.findUnique({
          where: { id: uid },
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

        return { user: profile, score };
      }),
    );

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit);
  }

  async getLikeStats(
    activityId: string,
    userId: string,
    opts: { includeSamples?: boolean } = {},
  ) {
    const activity = await this.prisma.activity.findUnique({
      where: { id: activityId },
      select: { id: true },
    });
    if (!activity) throw new NotFoundException('Actividad no encontrada');

    const [activityInterests, ticketRows] = await this.prisma.$transaction([
      this.prisma.activityInterest.findMany({
        where: { activityId },
        select: { interestSlug: true },
      }),
      this.prisma.ticket.findMany({
        where: {
          activityId,
          userId: { not: userId },
          status: { in: [TicketStatus.PAID, TicketStatus.PENDING] },
        },
        select: { userId: true },
      }),
    ]);

    const subscribedSet = new Set<string>(ticketRows.map((r) => r.userId));

    const interestSlugs = activityInterests.map((a) => a.interestSlug);
    let preferencesSet = new Set<string>();
    if (interestSlugs.length > 0) {
      const preferenceRows = await this.prisma.userInterest.findMany({
        where: {
          interestSlug: { in: interestSlugs },
          userId: { not: userId },
        },
        select: { userId: true },
      });
      preferencesSet = new Set(preferenceRows.map((r) => r.userId));
    }

    // Aseguramos que el usuario actual no quede en los sets
    subscribedSet.delete(userId);
    preferencesSet.delete(userId);

    // No dupliquemos inscritos dentro del bloque de preferencias
    if (preferencesSet.size > 0 && subscribedSet.size > 0) {
      for (const id of subscribedSet) {
        preferencesSet.delete(id);
      }
    }

    const unionIds = Array.from(new Set([...subscribedSet, ...preferencesSet]));

    let outboundLikes: Array<{ toUserId: string }> = [];
    let inboundLikes: Array<{ fromUserId: string }> = [];
    if (unionIds.length > 0) {
      [outboundLikes, inboundLikes] = await Promise.all([
        this.prisma.like.findMany({
          where: {
            fromUserId: userId,
            toUserId: { in: unionIds },
            value: SwipeValue.LIKE,
          },
          select: { toUserId: true },
        }),
        this.prisma.like.findMany({
          where: {
            toUserId: userId,
            fromUserId: { in: unionIds },
            value: SwipeValue.LIKE,
          },
          select: { fromUserId: true },
        }),
      ]);
    }

    const likedByMeSet = new Set(outboundLikes.map((l) => l.toUserId));
    const likedMeSet = new Set(inboundLikes.map((l) => l.fromUserId));

    const subscribedRaw = this.computeGroupStats(subscribedSet, likedByMeSet, likedMeSet);
    const preferencesRaw = this.computeGroupStats(preferencesSet, likedByMeSet, likedMeSet);

    let sampleMap: Map<string, SampleUser> | null = null;
    if (opts.includeSamples) {
      const sampleIds = new Set<string>();
      [
        ...subscribedRaw.sampleIds.likedMe,
        ...subscribedRaw.sampleIds.likedByMe,
        ...subscribedRaw.sampleIds.mutual,
        ...preferencesRaw.sampleIds.likedMe,
        ...preferencesRaw.sampleIds.likedByMe,
        ...preferencesRaw.sampleIds.mutual,
      ].forEach((id) => sampleIds.add(id));

      if (sampleIds.size > 0) {
        const users = await this.prisma.user.findMany({
          where: { id: { in: Array.from(sampleIds) } },
          select: {
            id: true,
            profile: {
              select: {
                name: true,
                photos: {
                  orderBy: { sortOrder: 'asc' },
                  take: 1,
                  select: { url: true },
                },
              },
            },
          },
        });
        sampleMap = new Map(
          users.map((u) => [
            u.id,
            {
              id: u.id,
              name: u.profile?.name ?? null,
              photoUrl: u.profile?.photos?.[0]?.url ?? null,
            } satisfies SampleUser,
          ]),
        );
      } else {
        sampleMap = new Map();
      }
    }

    const subscribed = this.finalizeGroupStats(subscribedRaw, sampleMap);
    const preferences = this.finalizeGroupStats(preferencesRaw, sampleMap);

    return {
      activityId,
      subscribedCount: subscribed.total,
      likedMeCount: subscribed.likedMe,
      likedByMeCount: subscribed.likedByMe,
      mutualCount: subscribed.mutual,
      samples: subscribed.samples,
      preferencesCount: preferences.total,
      preferencesLikedMeCount: preferences.likedMe,
      preferencesLikedByMeCount: preferences.likedByMe,
      preferencesMutualCount: preferences.mutual,
      preferencesSamples: preferences.samples,
      subscribed,
      preferences,
    };
  }

  private computeGroupStats(
    ids: Set<string>,
    likedByMeSet: Set<string>,
    likedMeSet: Set<string>,
  ): RawGroupStats {
    const arr = Array.from(ids);
    const likedByMeIds = arr.filter((id) => likedByMeSet.has(id));
    const likedMeIds = arr.filter((id) => likedMeSet.has(id));
    const mutualIds = likedByMeIds.filter((id) => likedMeSet.has(id));

    const limit = (list: string[]) => Array.from(new Set(list)).slice(0, SAMPLE_LIMIT);

    return {
      total: arr.length,
      likedByMeCount: likedByMeIds.length,
      likedMeCount: likedMeIds.length,
      mutualCount: new Set(mutualIds).size,
      sampleIds: {
        likedByMe: limit(likedByMeIds),
        likedMe: limit(likedMeIds),
        mutual: limit(mutualIds),
      },
    };
  }

  private finalizeGroupStats(raw: RawGroupStats, sampleMap: Map<string, SampleUser> | null): FinalGroupStats {
    const base: FinalGroupStats = {
      total: raw.total,
      likedByMe: raw.likedByMeCount,
      likedMe: raw.likedMeCount,
      mutual: raw.mutualCount,
    };

    if (!sampleMap) {
      return base;
    }

    const mapSamples = (ids: string[]) =>
      ids.map((id) => sampleMap?.get(id) ?? { id, name: null, photoUrl: null });

    const hasSamples =
      raw.sampleIds.likedByMe.length > 0 ||
      raw.sampleIds.likedMe.length > 0 ||
      raw.sampleIds.mutual.length > 0;

    if (!hasSamples) {
      return base;
    }

    return {
      ...base,
      samples: {
        likedByMe: mapSamples(raw.sampleIds.likedByMe),
        likedMe: mapSamples(raw.sampleIds.likedMe),
        mutual: mapSamples(raw.sampleIds.mutual),
      },
    };
  }
}
