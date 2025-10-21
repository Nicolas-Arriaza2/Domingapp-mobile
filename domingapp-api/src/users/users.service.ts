import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProfileUpdateDto } from './dto/profile-update.dto';
import { PhotoCreateDto } from './dto/photo-create.dto';



@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async getMyProfile(userId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      include: { photos: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!profile) {
      const created = await this.prisma.profile.create({
        data: { userId, name: 'Nuevo usuario' },
        include: { photos: true },
      });
      return created;
    }
    return profile;
  }

  async updateMyProfile(userId: string, dto: ProfileUpdateDto) {
    const birth = dto.birthdate ? new Date(dto.birthdate) : undefined;

    const updated = await this.prisma.profile.upsert({
      where: { userId },
      update: {
        name: dto.name,
        bio: dto.bio,
        birthdate: birth,
        gender: dto.gender,
      },
      create: {
        userId,
        name: dto.name || 'Nuevo usuario',
        bio: dto.bio,
        birthdate: birth,
        gender: dto.gender,
      },
      include: { photos: { orderBy: { sortOrder: 'asc' } } },
    });

    return updated;
  }

  async addPhoto(userId: string, dto: PhotoCreateDto) {
    const profile = await this.prisma.profile.findUnique({ where: { userId } });
    if (!profile) throw new NotFoundException('Profile not found for user');

    const count = await this.prisma.photo.count({ where: { profileId: profile.id } });
    if (count >= 3) throw new BadRequestException('Maximum of 3 photos allowed');

    let sortOrder = dto.sortOrder;
    if (sortOrder === undefined || sortOrder === null) {
      const existing = await this.prisma.photo.findMany({
        where: { profileId: profile.id },
        select: { sortOrder: true },
      });
      const used = new Set(existing.map((p) => p.sortOrder));
      for (let i = 0; i <= 2; i++) {
        if (!used.has(i)) {
          sortOrder = i;
          break;
        }
      }
      if (sortOrder === undefined) sortOrder = 0;
    }

    const created = await this.prisma.photo.create({
      data: {
        profileId: profile.id,
        url: dto.url,
        sortOrder,
      },
    });
    return created;
  }

  async deletePhoto(userId: string, photoId: string) {
    const photo = await this.prisma.photo.findUnique({
      where: { id: photoId },
      include: { profile: true },
    });
    if (!photo || photo.profile.userId !== userId) throw new NotFoundException('Photo not found');

    await this.prisma.photo.delete({ where: { id: photoId } });
    return { ok: true };
  }

  // NUEVO: reordenar fotos 0..2 según arreglo de IDs
  async reorderPhotos(userId: string, ids: string[]) {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!profile) throw new NotFoundException('Profile not found');

    const photos = await this.prisma.photo.findMany({
      where: { id: { in: ids }, profileId: profile.id },
      select: { id: true },
    });
    if (photos.length !== ids.length) {
      throw new BadRequestException('Invalid photo ids');
    }

    const ops = ids.map((id, idx) =>
      this.prisma.photo.update({ where: { id }, data: { sortOrder: idx } }),
    );
    await this.prisma.$transaction(ops);

    return { ok: true };
  }

  private buildUpcomingActivityFilter(now: Date) {
    return {
      OR: [
        { endAt: { gte: now } },
        {
          AND: [
            { endAt: null },
            { startAt: { gte: now } },
          ],
        },
      ],
    };
  }

  async getMyActivityPreferences(userId: string) {
    const now = new Date();
    const upcomingFilter = this.buildUpcomingActivityFilter(now);

    const [upcoming] = await this.prisma.$transaction([
      this.prisma.userActivityPreference.findMany({
        where: {
          userId,
          activity: { is: upcomingFilter },
        },
        include: {
          activity: {
            select: {
              id: true,
              title: true,
              startAt: true,
              endAt: true,
              type: true,
            },
          },
        },
        orderBy: { activity: { startAt: 'asc' } },
      }),
      this.prisma.userActivityPreference.deleteMany({
        where: {
          userId,
          activity: { isNot: upcomingFilter },
        },
      }),
    ]);

    return {
      activityIds: upcoming.map((pref) => pref.activityId),
      activities: upcoming.map((pref) => ({
        id: pref.activity.id,
        title: pref.activity.title,
        startsAt: pref.activity.startAt,
        endsAt: pref.activity.endAt,
        type: pref.activity.type,
      })),
    };
  }

  async setMyActivityPreferences(userId: string, activityIds: string[]) {
    const uniqueIds = Array.from(
      new Set(
        activityIds
          .map((id) => String(id || '').trim())
          .filter(Boolean),
      ),
    );

    const now = new Date();
    const upcomingFilter = this.buildUpcomingActivityFilter(now);

    if (uniqueIds.length === 0) {
      await this.prisma.userActivityPreference.deleteMany({ where: { userId } });
      return { ok: true, activityIds: [] };
    }

    const validActivities = await this.prisma.activity.findMany({
      where: {
        id: { in: uniqueIds },
        ...upcomingFilter,
      },
      select: { id: true },
    });

    const validIds = validActivities.map((a) => a.id);

    const ops = [
      this.prisma.userActivityPreference.deleteMany({ where: { userId } }),
    ];

    if (validIds.length) {
      ops.push(
        this.prisma.userActivityPreference.createMany({
          data: validIds.map((id) => ({ userId, activityId: id })),
          skipDuplicates: true,
        }),
      );
    }

    await this.prisma.$transaction(ops);

    return { ok: true, activityIds: validIds };
  }

  async getMyInterests(userId: string) {
    const rows = await this.prisma.userInterest.findMany({
      where: { userId },
      select: { interestSlug: true },
      orderBy: { interestSlug: 'asc' },
    });
    return { interests: rows.map(r => r.interestSlug) };
  }

  async setMyInterests(userId: string, interests: string[]) {
    // normaliza y dedup
    const slugs = Array.from(
      new Set(
        interests
          .map(s => String(s || '').trim().toLowerCase())
          .filter(Boolean)
      )
    );

    if (slugs.length < 3) {
      throw new BadRequestException('Debes elegir al menos 3 intereses');
    }

    // validar existencia
    const existing = await this.prisma.interest.findMany({
      where: { slug: { in: slugs } },
      select: { slug: true, isOffered: true },
    });
    const found = new Set(existing.map(i => i.slug));
    const unknown = slugs.filter(s => !found.has(s));
    if (unknown.length) {
      throw new BadRequestException(`Intereses inválidos: ${unknown.join(', ')}`);
    }

    // al menos 1 vigente
    const hasOffered = existing.some(i => i.isOffered);
    if (!hasOffered) {
      throw new BadRequestException('Elige al menos 1 interés vigente');
    }

    await this.prisma.$transaction([
      this.prisma.userInterest.deleteMany({ where: { userId } }),
      this.prisma.userInterest.createMany({
        data: slugs.map(slug => ({ userId, interestSlug: slug })),
      }),
    ]);

    return { ok: true, interests: slugs };
  }
}
