import * as dotenv from 'dotenv';
import { fromBackendRoot } from './config/backend-root';

// Carga apps/backend-api/.env sin importar dónde quede el código compilado
// (dist/ se borra en cada build, así que nunca hay que copiar nada ahí).
dotenv.config({ path: fromBackendRoot('.env') });

import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { json, urlencoded } from 'express';
import { FirestoreQuotaFilter } from './common/firestore-quota.filter';
import { readCacheInvalidationMiddleware } from './common/read-cache';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // 1. AUMENTAR LÍMITE DE CARGA (Vital para Cloudinary)
  app.use(json({ limit: '50mb' }));
  app.use(urlencoded({ extended: true, limit: '50mb' }));
  // Vacía la caché de lecturas cuando una petición modifica datos.
  app.use(readCacheInvalidationMiddleware);

  // 2. CONFIGURACIÓN DE CORS (Combinada)
  app.enableCors({
    origin: true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
    allowedHeaders: 'Content-Type, Accept, Authorization, X-Reauth-Token',
  });

  // 3. CUOTA DE FIRESTORE AGOTADA -> 503 claro en vez de 500 con stack trace
  const { httpAdapter } = app.get(HttpAdapterHost);
  app.useGlobalFilters(new FirestoreQuotaFilter(httpAdapter));

  // 4. INICIAR SERVIDOR
  const port = Number(process.env.PORT) || 3000;
  await app.listen(port);
  console.log(`Backend corriendo en el puerto ${port}`);
}
void bootstrap();
