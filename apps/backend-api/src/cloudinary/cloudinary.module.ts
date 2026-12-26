import { Module } from '@nestjs/common';
import { CloudinaryProvider } from './cloudinary.provider'; // El archivo que tú me diste
import { CloudinaryService } from './cloudinary.service';

@Module({
  providers: [CloudinaryProvider, CloudinaryService],
  exports: [CloudinaryProvider, CloudinaryService],
})
export class CloudinaryModule {}