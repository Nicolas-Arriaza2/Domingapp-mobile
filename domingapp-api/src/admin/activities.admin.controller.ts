import { Body, Controller, Param, Post, Put, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ActivitiesAdminService } from './activities.admin.service';
import { CreateActivityDto, UpdateActivityDto } from './dto/activity.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin/activities')
export class ActivitiesAdminController {
  constructor(private readonly admin: ActivitiesAdminService) {}

  @Post()
  create(@Body() dto: CreateActivityDto) {
    return this.admin.create(dto);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdateActivityDto) {
    return this.admin.update(id, dto);
  }
}
