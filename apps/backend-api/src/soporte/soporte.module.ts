import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { SoporteService } from './soporte.service';
import { SoporteController } from './soporte.controller';
// IMPORTANTE: Si SoporteService usa FIREBASE_FIRESTORE, debes importar AuthModule (o donde lo definas)
import { AuthModule } from '../auth/auth.module'; 

@Module({
  imports: [MailModule, AuthModule], // Esto permite usar @Inject(FIREBASE_FIRESTORE)
  controllers: [SoporteController], // <--- ESTO ES VITAL
  providers: [SoporteService],
})
export class SoporteModule {}
