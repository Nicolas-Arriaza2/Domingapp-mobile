import { Body, Controller, Delete, Get, Param, Post, Put, Req, UseGuards, BadRequestException } from '@nestjs/common';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { ProfileUpdateDto } from './dto/profile-update.dto';
import { PhotoCreateDto } from './dto/photo-create.dto';

class PhotosReorderDto {
  ids: string[];
}

class SetInterestsDto {
  interests: string[]; // slugs
}

class SetActivityPreferencesDto {
  activityIds: string[];
}

@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  // GET /users/me/profile
  @Get('me/profile')
  getMyProfile(@Req() req: any) {
    const userId = req.user.sub as string;
    return this.users.getMyProfile(userId);
  }

  // PUT /users/me/profile
  @Put('me/profile')
  updateMyProfile(@Req() req: any, @Body() dto: ProfileUpdateDto) {
    const userId = req.user.sub as string;
    return this.users.updateMyProfile(userId, dto);
  }

  // POST /users/me/photos
  @Post('me/photos')
  addPhoto(@Req() req: any, @Body() dto: PhotoCreateDto) {
    const userId = req.user.sub as string;
    return this.users.addPhoto(userId, dto);
  }

  // DELETE /users/me/photos/:photoId
  @Delete('me/photos/:photoId')
  deletePhoto(@Req() req: any, @Param('photoId') photoId: string) {
    const userId = req.user.sub as string;
    return this.users.deletePhoto(userId, photoId);
  }

  // PUT /users/me/photos/reorder
  @Put('me/photos/reorder')
  reorder(@Req() req: any, @Body() dto: PhotosReorderDto) {
    const userId = req.user.sub as string;
    return this.users.reorderPhotos(userId, dto.ids);
  }

  // ====== NUEVO: preferencias de actividades ======

  @Get('me/activity-preferences')
  async getMyActivityPreferences(@Req() req: any) {
    const userId = req.user.sub as string;
    return this.users.getMyActivityPreferences(userId);
  }

  @Put('me/activity-preferences')
  async setMyActivityPreferences(@Req() req: any, @Body() dto: SetActivityPreferencesDto) {
    const userId = req.user.sub as string;
    if (!dto || !Array.isArray(dto.activityIds)) {
      throw new BadRequestException('activityIds must be an array of ids');
    }
    return this.users.setMyActivityPreferences(userId, dto.activityIds);
  }

  // ====== NUEVO: intereses del usuario ======

  // GET /users/me/interests — lista mis intereses (slugs)
  @Get('me/interests')
  async getMyInterests(@Req() req: any) {
    const userId = req.user.sub as string;
    return this.users.getMyInterests(userId);
  }

  // PUT /users/me/interests — setea intereses (mín 3 y ≥1 vigente)
  @Put('me/interests')
  async setMyInterests(@Req() req: any, @Body() dto: SetInterestsDto) {
    const userId = req.user.sub as string;
    if (!dto || !Array.isArray(dto.interests)) {
      throw new BadRequestException('interests must be an array of slugs');
    }
    return this.users.setMyInterests(userId, dto.interests);
  }
}
