import { Controller, Get, Post, Patch, Delete, Body, Param } from '@nestjs/common';
import { AnunciosService } from './anuncios.service';
import { CreateAnnouncementDto, UpdateAnnouncementDto } from './dto/create-announcement.dto';
import { Public, Roles } from '../auth/access.decorators';

@Controller('anuncios')
export class AnunciosController {
  constructor(private readonly anunciosService: AnunciosService) {}

  // CREATE: Crear un nuevo anuncio
  @Roles('admin')
  @Post()
  create(@Body() dto: CreateAnnouncementDto) {
    return this.anunciosService.create(dto);
  }

  // READ (Usuarios): Obtener solo los anuncios activos
  @Public()
  @Get()
  findAllActive() {
    return this.anunciosService.findAllActive();
  }

  // READ (Admin): Obtener todos los anuncios (activos y ocultos)
  @Roles('admin')
  @Get('all')
  findAllForAdmin() {
    return this.anunciosService.findAll();
  }

  // UPDATE: Editar un anuncio existente o cambiar su visibilidad
  @Roles('admin')
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateAnnouncementDto) {
    return this.anunciosService.update(id, dto);
  }

  // DELETE: Eliminar un anuncio permanentemente
  @Roles('admin')
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.anunciosService.remove(id);
  }
}