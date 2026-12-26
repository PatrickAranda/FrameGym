import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccessGuard } from './auth/access.guard';
import { AppController } from './app.controller';
import { AppService } from './app.service';

// --- Módulos Base ---
import { AuthModule } from './auth/auth.module';
import { HealthToolsModule } from './health-tools/health-tools.module';
import { UserModule } from './user/user.module';
import { AccountModule } from './account/account.module';
import { ProgressModule } from './progress/progress.module';

// --- Módulos Específicos ---
import { WikiMuscleModule } from './wiki-muscle/wiki-muscle.module';
import { NutritionModule } from './nutrition/nutrition.module';
import { SoporteModule } from './soporte/soporte.module';
import { TiendaModule } from './tienda/tienda.module';
import { MembershipModule } from './membership/membership.module';
import { SucursalesModule } from './sucursales/sucursales.module';
import { AnunciosModule } from './anuncios/anuncios.module';
import { StaffModule } from './staff/staff.module';
import { MaquinesModule } from './maquines/maquines.module';
import { CommunityModule } from './community/community.module';
import { TransbankModule } from './transbank/transbank.module'; // <-- Módulo de Anuncios integrado

// --- NUEVO: Rutinas (User/Admin) ---
import { RutinasAdminModule } from './RutinasAdmin/rutinas-admin.module';

// --- Atlas para admin y staff ---
import { AtlasOpsModule } from './atlas-ops/atlas-ops.module';

// --- Módulos de Infraestructura ---
import { CloudinaryModule } from './cloudinary/cloudinary.module';

@Module({
  imports: [
    // 1. Core / Base
    AuthModule,
    HealthToolsModule,
    UserModule,
    AccountModule, // Mi Cuenta segura (verificación por contraseña o código)
    ProgressModule,

    // 2. Funcionalidades de la App
    WikiMuscleModule,
    NutritionModule,
    SoporteModule,
    TiendaModule,
    MembershipModule,
    SucursalesModule,
    AnunciosModule,
    StaffModule,
    MaquinesModule,
    CommunityModule,
    TransbankModule,
     // <-- Registrado en las funcionalidades

    // 3. Rutinas (nuevo)
    RutinasAdminModule,

    // 4. Atlas de operaciones (admin y staff)
    AtlasOpsModule,

    // 5. Servicios Externos
    CloudinaryModule,
  ],
  controllers: [AppController],
  // Toda ruta exige sesión salvo las marcadas con @Public().
  providers: [AppService, { provide: APP_GUARD, useClass: AccessGuard }],
})
export class AppModule {}