// En: apps/backend-api/src/health-tools/dto/calculate-calories.dto.ts
import { IsString, IsNumber, IsPositive, IsIn, IsNotEmpty } from 'class-validator';

const validGenders = ['male', 'female'];
const validActivityLevels = ['1.2', '1.375', '1.55', '1.725', '1.9'];
const validGoals = ['lose_fast', 'lose_slow', 'maintain', 'gain_slow', 'gain_fast'];

export class CalculateCaloriesDto {
  @IsIn(validGenders)
  @IsString()
  @IsNotEmpty()
  gender: string;

  @IsNumber()
  @IsPositive()
  age: number;

  @IsNumber()
  @IsPositive()
  weight: number;

  @IsNumber()
  @IsPositive()
  height: number;

  @IsIn(validActivityLevels)
  @IsString()
  @IsNotEmpty()
  activityLevel: string;

  @IsIn(validGoals)
  @IsString()
  @IsNotEmpty()
  goal: string;
}
