import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt.guard';

class PresignDto { filename: string }

@UseGuards(JwtAuthGuard)
@Controller('upload')
export class UploadController {
  @Post('presign')
  presign(@Body() dto: PresignDto) {
    const publicUrl = `https://cdn.domingapp.mock/${Date.now()}_${dto.filename}`;
    const signedUrl = publicUrl; // en prod sería la URL de PUT del storage
    return { signedUrl, publicUrl, method: 'PUT', headers: {} };
  }
}
