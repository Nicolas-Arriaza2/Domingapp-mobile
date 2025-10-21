import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma/prisma.service'; // o PrismaModule si lo tienes

@Module({
  controllers: [UsersController], // 👈 Asegúrate que esté aquí
  providers: [UsersService, PrismaService],
  exports: [UsersService],
})
export class UsersModule {}
