import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { AnunciosController } from './anuncios.controller';
import { AnunciosService } from './anuncios.service';

@Module({
  imports: [MailModule],
  controllers: [AnunciosController],
  providers: [AnunciosService],
})
export class AnunciosModule {}