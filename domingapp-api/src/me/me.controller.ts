import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Put,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { PrismaService } from '../prisma/prisma.service';
import { UserId } from '../users/user-id.decorator';

@Controller()
@UseGuards(JwtAuthGuard)
export class MeController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('me')
  async me(@UserId() userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        phone: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
        profile: {
          select: {
            name: true,
            bio: true,
            birthdate: true,
            gender: true,
            photos: {
              orderBy: { sortOrder: 'asc' },
              select: { id: true, url: true, sortOrder: true },
            },
          },
        },
      },
    });

    return {
      id: user?.id,
      email: user?.email,
      phone: user?.phone,
      emailVerifiedAt: user?.emailVerifiedAt,
      phoneVerifiedAt: user?.phoneVerifiedAt,
      name: user?.profile?.name ?? null,
      bio: user?.profile?.bio ?? null,
      birthdate: user?.profile?.birthdate ?? null,
      gender: user?.profile?.gender ?? null,
      photos: user?.profile?.photos ?? [],
    };
  }

  @Put('me/profile')
  async updateProfile(@UserId() userId: string, @Body() body: any) {
    // NOTA: name es requerido en tu schema → no permitimos null aquí.
    const patch: {
      name?: string;                // requerido en CREATE, opcional en UPDATE (pero no null)
      bio?: string | null;
      birthdate?: Date | null;
      gender?: string | null;
    } = {};

    if (body.name !== undefined) {
      if (typeof body.name !== 'string') {
        throw new BadRequestException('name must be a string');
      }
      patch.name = body.name; // no null
    }

    if (body.bio !== undefined) {
      if (body.bio !== null && typeof body.bio !== 'string') {
        throw new BadRequestException('bio must be a string or null');
      }
      patch.bio = body.bio ?? null;
    }

    if (body.birthdate !== undefined) {
      if (body.birthdate === null || body.birthdate === '') {
        patch.birthdate = null;
      } else if (typeof body.birthdate === 'string') {
        const d = new Date(body.birthdate);
        if (Number.isNaN(d.getTime())) {
          throw new BadRequestException('birthdate must be YYYY-MM-DD or null');
        }
        patch.birthdate = d;
      } else {
        throw new BadRequestException('birthdate must be YYYY-MM-DD or null');
      }
    }

    if (body.gender !== undefined) {
      if (body.gender !== null && typeof body.gender !== 'string') {
        throw new BadRequestException('gender must be a string or null');
      }
      patch.gender = body.gender ?? null;
    }

    // Si no existe profile, hay que CREAR con name obligatorio
    // Usamos un fallback si no vino en body: 'Usuario'
    const created = await this.prisma.profile.upsert({
      where: { userId },
      update: {
        // solo asignamos lo que vino
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.bio !== undefined ? { bio: patch.bio } : {}),
        ...(patch.birthdate !== undefined ? { birthdate: patch.birthdate } : {}),
        ...(patch.gender !== undefined ? { gender: patch.gender } : {}),
      },
      create: {
        user: { connect: { id: userId } },
        name: patch.name ?? 'Usuario', // ✅ requerido por el schema
        ...(patch.bio !== undefined ? { bio: patch.bio } : {}),
        ...(patch.birthdate !== undefined ? { birthdate: patch.birthdate } : {}),
        ...(patch.gender !== undefined ? { gender: patch.gender } : {}),
      },
      select: {
        name: true,
        bio: true,
        birthdate: true,
        gender: true,
        photos: {
          orderBy: { sortOrder: 'asc' },
          select: { id: true, url: true, sortOrder: true },
        },
      },
    });

    return { ok: true, profile: created };
  }
}
