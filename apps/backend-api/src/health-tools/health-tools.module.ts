// En: apps/backend-api/src/health-tools/health-tools.module.ts
import { Module } from '@nestjs/common';
import { HealthToolsController } from './health-tools.controller';
import { HealthToolsService } from './health-tools.service';

@Module({
  controllers: [HealthToolsController],
  providers: [HealthToolsService],
})
export class HealthToolsModule {}
