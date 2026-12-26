import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import * as admin from 'firebase-admin';
import * as fs from 'fs';
import { fromBackendRoot } from '../config/backend-root';
import { FIREBASE_AUTH, FIREBASE_FIRESTORE } from './auth.constants';
import { MailModule } from '../mail/mail.module';

@Module({
  imports: [MailModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    {
      provide: FIREBASE_AUTH,
      useFactory: () => {
        if (admin.apps.length === 0) {
          // Por defecto apps/backend-api/firebase-service-account.json.
          // Se puede cambiar con FIREBASE_SERVICE_ACCOUNT_PATH en el .env
          // (ruta absoluta, o relativa a apps/backend-api).
          const serviceAccountPath = fromBackendRoot(
            process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
              'firebase-service-account.json',
          );
          if (!fs.existsSync(serviceAccountPath)) {
            throw new Error(
              `No se encontró la credencial de Firebase en ${serviceAccountPath}. ` +
                'Coloca firebase-service-account.json en apps/backend-api/ ' +
                'o define FIREBASE_SERVICE_ACCOUNT_PATH en apps/backend-api/.env.',
            );
          }
          admin.initializeApp({
            credential: admin.credential.cert(serviceAccountPath),
          });
        }
        return admin.auth();
      },
    },
    {
      provide: FIREBASE_FIRESTORE,
      useFactory: () => {
        return admin.firestore();
      },
    },
  ],
  // 👇 CAMBIO REALIZADO AQUÍ: Exportamos los providers para que otros módulos los usen
  exports: [AuthService, FIREBASE_AUTH, FIREBASE_FIRESTORE],
})
export class AuthModule {}
