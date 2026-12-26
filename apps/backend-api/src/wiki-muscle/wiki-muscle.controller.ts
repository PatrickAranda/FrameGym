import { 
  Controller, 
  Get, 
  Post, 
  Put, 
  Delete, 
  Body, 
  Param, 
  Query, 
  UseInterceptors, 
  UploadedFile 
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { WikiMuscleService } from './wiki-muscle.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service'; 
import { CreateExerciseDto } from './dto/create-exercise.dto';
import { Public, Roles } from '../auth/access.decorators';

@Controller('wiki-muscle')
export class WikiMuscleController {
  constructor(
    private readonly wikiService: WikiMuscleService,
    private readonly cloudinaryService: CloudinaryService // Inyección del servicio de imágenes
  ) {}

  // POST: Crear (Soporta Archivos y Texto)
  @Roles('admin')
  @Post('exercises')
  @UseInterceptors(FileInterceptor('file')) // 'file' debe coincidir con el nombre del campo en el FormData del frontend
  async create(
    @Body() exerciseData: any, // Los datos llegan como objeto plano
    @UploadedFile() file: Express.Multer.File, // El archivo capturado
  ) {
    let mediaUrl = exerciseData.mediaUrl || '';

    // 1. Si hay archivo, lo subimos a Cloudinary
    if (file) {
      try {
        const result = await this.cloudinaryService.uploadFile(file);
        mediaUrl = result.secure_url; // Obtenemos la URL segura
      } catch (error) {
        console.error('Error subiendo imagen a Cloudinary:', error);
        // Opcional: lanzar error si la imagen es obligatoria
      }
    }

    // 2. Construimos el DTO con los datos y la URL final
    const exercise: CreateExerciseDto = {
      nombre: exerciseData.nombre,
      descripcion: exerciseData.descripcion,
      grupoMuscular: exerciseData.grupoMuscular,
      equipamiento: exerciseData.equipamiento,
      mediaUrl: mediaUrl,
    };

    // 3. Guardamos en Firebase
    return this.wikiService.create(exercise);
  }

  // GET: Obtener todos
  @Public()
  @Get('exercises')
  findAll() {
    return this.wikiService.findAll();
  }

  // GET: Obtener por grupo
  @Public()
  @Get('exercises/group')
  findByGroup(@Query('name') group: string) {
    return this.wikiService.findByGroup(group);
  }

  // PUT: Editar
  @Roles('admin')
  @Put('exercises/:id')
  update(@Param('id') id: string, @Body() data: CreateExerciseDto) { 
    // Nota: Si quisieras editar la imagen, necesitarías una lógica similar al Create
    return this.wikiService.update(id, data);
  }

  // DELETE: Borrar
  @Roles('admin')
  @Delete('exercises/:id')
  delete(@Param('id') id: string) {
    return this.wikiService.delete(id);
  }
}