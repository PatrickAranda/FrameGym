// En: apps/backend-api/src/health-tools/health-tools.controller.ts
import { Controller, Post, Body, ValidationPipe } from '@nestjs/common';
import { HealthToolsService } from './health-tools.service';
import { CalculateImcDto } from './dto/calculate-imc.dto';
import { CalculateCaloriesDto } from './dto/calculate-calories.dto'; // <-- 1. Importar el DTO de calorías
import { Public } from '../auth/access.decorators';

@Controller('health-tools')
@Public()
export class HealthToolsController {
  constructor(private readonly healthToolsService: HealthToolsService) {}

  @Post('imc')
  calculateImc(@Body(new ValidationPipe()) calculateImcDto: CalculateImcDto) {
    return this.healthToolsService.calculateImc(calculateImcDto);
  }

  // --- MÉTODO AÑADIDO ---
  @Post('calories') // <-- 2. Nueva ruta POST a /health-tools/calories
  calculateCalories(@Body(new ValidationPipe()) calculateCaloriesDto: CalculateCaloriesDto) {
    return this.healthToolsService.calculateCalories(calculateCaloriesDto);
  }
}
