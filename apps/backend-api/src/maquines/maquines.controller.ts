import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import {
  MaquinesService,
  type MachinePayload,
  type MachineStatus,
} from './maquines.service';
import { Roles } from '../auth/access.decorators';

@Controller('maquines')
export class MaquinesController {
  constructor(private readonly maquinesService: MaquinesService) {}

  @Get('sucursales')
  async getSucursales() {
    return this.maquinesService.getSucursales();
  }

  @Get()
  async getMachines(@Query('sucursalId') sucursalId?: string) {
    return this.maquinesService.getMachinesBySucursal(sucursalId);
  }

  @Roles('admin')
  @Post()
  async createMachine(@Body() body: MachinePayload) {
    return this.maquinesService.createMachine(body);
  }

  @Roles('admin')
  @Patch(':id')
  async updateMachine(
    @Param('id') id: string,
    @Body() body: Partial<MachinePayload>,
  ) {
    return this.maquinesService.updateMachine(id, body);
  }

  @Roles('admin')
  @Patch(':id/estado')
  async updateStatus(
    @Param('id') id: string,
    @Body('estado') estado: MachineStatus,
  ) {
    return this.maquinesService.updateMachineStatus(id, estado);
  }

  @Roles('admin')
  @Delete(':id')
  async deleteMachine(@Param('id') id: string) {
    return this.maquinesService.deleteMachine(id);
  }
}