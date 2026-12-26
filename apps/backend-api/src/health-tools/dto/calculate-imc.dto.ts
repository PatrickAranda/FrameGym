// En: apps/backend-api/src/health-tools/dto/calculate-imc.dto.ts
import { IsNumber, IsPositive } from 'class-validator';

export class CalculateImcDto {
  @IsNumber()
  @IsPositive()
  height: number;

  @IsNumber()
  @IsPositive()
  weight: number;
}
