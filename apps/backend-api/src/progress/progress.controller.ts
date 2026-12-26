import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  Req,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '../auth/auth.guard';
import { ProgressService } from './progress.service';

@Controller('progress')
@UseGuards(AuthGuard)
export class ProgressController {
  constructor(private readonly progressService: ProgressService) {}

  @Get()
  getProgress(@Req() req: any) {
    return this.progressService.getUserProgress(req.user.uid);
  }

  @Patch('profile')
  updateProfile(@Req() req: any, @Body() body: any) {
    return this.progressService.updateUserProfile(req.user.uid, body);
  }

  @Post('avatar')
  @UseInterceptors(FileInterceptor('file'))
  uploadAvatar(@Req() req: any, @UploadedFile() file: Express.Multer.File) {
    return this.progressService.uploadProfilePhoto(req.user.uid, file);
  }

  @Post('record')
  addRecord(@Req() req: any, @Body() body: any) {
    return this.progressService.addProgressRecord(req.user.uid, body);
  }

  @Delete('record/:id')
  deleteRecord(@Req() req: any, @Param('id') id: string) {
    return this.progressService.deleteProgressRecord(req.user.uid, id);
  }

  @Post('gallery')
  @UseInterceptors(FileInterceptor('file'))
  uploadGalleryPhoto(
    @Req() req: any,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: { angle?: string; fecha?: string; label?: string },
  ) {
    return this.progressService.uploadGalleryPhoto(req.user.uid, file, body);
  }

  @Post('daily')
  @UseInterceptors(FileInterceptor('file'))
  uploadDaily(
    @Req() req: any,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: { angle?: string; fecha?: string; label?: string },
  ) {
    return this.progressService.uploadGalleryPhoto(req.user.uid, file, body);
  }

  @Delete('gallery/:id')
  deleteGalleryPhoto(@Req() req: any, @Param('id') id: string) {
    return this.progressService.deleteGalleryPhoto(req.user.uid, id);
  }

  @Delete(':id')
  deletePhoto(@Req() req: any, @Param('id') id: string) {
    return this.progressService.deleteGalleryPhoto(req.user.uid, id);
  }
}