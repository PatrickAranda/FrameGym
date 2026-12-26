import 'multer';
import { Controller, Get, Post, Patch, Delete, Param, Body, UseInterceptors, UploadedFile } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SucursalesService } from './sucursales.service';
import { Public, Roles } from '../auth/access.decorators';

@Controller('sucursales')
export class SucursalesController {
  constructor(private readonly sucursalesService: SucursalesService) {}

  @Public()
  @Get()
  getAllSucursales() {
    return this.sucursalesService.getAllSucursales();
  }

  @Roles('admin')
  @Post(':id/mapa')
  @UseInterceptors(FileInterceptor('image'))
  uploadMapa(@Param('id') sucursalId: string, @UploadedFile() file: Express.Multer.File) {
    return this.sucursalesService.uploadMapa(sucursalId, file);
  }

  @Roles('admin')
  @Post(':id/maquinas')
  @UseInterceptors(FileInterceptor('image'))
  addMaquina(@Param('id') sucursalId: string, @Body() body: any, @UploadedFile() file?: Express.Multer.File) {
    return this.sucursalesService.addMaquina(sucursalId, body, file);
  }

  @Roles('admin')
  @Post(':id/maquinas/:maquinaId/update')
  @UseInterceptors(FileInterceptor('image'))
  updateMaquina(@Param('id') sucursalId: string, @Param('maquinaId') maquinaId: string, @Body() body: any, @UploadedFile() file?: Express.Multer.File) {
    return this.sucursalesService.updateMaquina(sucursalId, maquinaId, body, file);
  }

  @Roles('admin')
  @Delete(':id/maquinas/:maquinaId')
  deleteMaquina(@Param('id') sucursalId: string, @Param('maquinaId') maquinaId: string) {
    return this.sucursalesService.deleteMaquina(sucursalId, maquinaId);
  }

  @Post(':id/maquinas/:maquinaId/reportar')
  reportarAveria(@Param('id') sucursalId: string, @Param('maquinaId') maquinaId: string, @Body() body: any) {
    return this.sucursalesService.reportarAveria(sucursalId, maquinaId, body);
  }

  @Roles('admin')
  @Get('admin/reportes')
  getReportesAdmin() {
    return this.sucursalesService.getReportesAdmin();
  }

  @Roles('admin')
  @Patch('admin/reportes/:reportId')
  updateReporteStatus(@Param('reportId') reportId: string, @Body('estadoTicket') estadoTicket: string) {
    return this.sucursalesService.updateReporteStatus(reportId, estadoTicket);
  }
}