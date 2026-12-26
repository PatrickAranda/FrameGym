import { Module } from '@nestjs/common';
import { MaquinesController } from './maquines.controller';
import { MaquinesService } from './maquines.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule],
  controllers: [MaquinesController],
  providers: [MaquinesService],
  exports: [MaquinesService],
})
export class MaquinesModule {}