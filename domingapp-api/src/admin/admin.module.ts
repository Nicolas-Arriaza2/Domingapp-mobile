import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ActivitiesAdminController } from './activities.admin.controller';
import { ActivitiesAdminService } from './activities.admin.service';
import { RolesGuard } from '../auth/roles.guard';

@Module({
  imports: [PrismaModule],
  controllers: [ActivitiesAdminController],
  providers: [ActivitiesAdminService, RolesGuard],
})
export class AdminModule {}
