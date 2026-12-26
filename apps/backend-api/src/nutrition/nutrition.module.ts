import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { NutritionController } from './nutrition.controller';
import { NutritionService } from './nutrition.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [MailModule, AuthModule],
  controllers: [NutritionController],
  providers: [NutritionService],
  exports: [NutritionService], // Exportamos por si otro módulo lo necesita
})
export class NutritionModule {}