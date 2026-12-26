import { Module } from '@nestjs/common';
import { TiendaController } from './tienda.controller';
import { TiendaService } from './tienda.service';
import { MailModule } from '../mail/mail.module';
import { CloudinaryProvider } from '../cloudinary/cloudinary.provider';

@Module({
  imports: [MailModule],
  controllers: [TiendaController],
  providers: [
    TiendaService,
    CloudinaryProvider,
  ],
  exports: [TiendaService],
})
export class TiendaModule {}