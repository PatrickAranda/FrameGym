import { Module } from '@nestjs/common';
import { WikiMuscleController } from './wiki-muscle.controller';
import { WikiMuscleService } from './wiki-muscle.service';
import { CloudinaryModule } from '../cloudinary/cloudinary.module'; // <--- IMPORTANTE

@Module({
  imports: [CloudinaryModule],
  controllers: [WikiMuscleController],
  providers: [WikiMuscleService],
})
export class WikiMuscleModule {}