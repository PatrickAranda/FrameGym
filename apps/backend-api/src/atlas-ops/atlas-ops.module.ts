import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MaquinesModule } from '../maquines/maquines.module';
import { StaffModule } from '../staff/staff.module';
import { AtlasOpsController } from './atlas-ops.controller';
import { AtlasOpsService } from './atlas-ops.service';

@Module({
  imports: [AuthModule, MaquinesModule, StaffModule],
  controllers: [AtlasOpsController],
  providers: [AtlasOpsService],
})
export class AtlasOpsModule {}
