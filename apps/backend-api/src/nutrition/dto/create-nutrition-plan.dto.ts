import { IsString, IsNumber, IsEnum, IsArray, IsBoolean, IsOptional, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

class MacrosDto {
  @IsNumber()
  protein!: number;

  @IsNumber()
  carbs!: number;

  @IsNumber()
  fats!: number;
}

export class CreateNutritionPlanDto {
  @IsString()
  title!: string;

  @IsString()
  description!: string;

  // Estos son los valores exactos que tu frontend debe enviar
  @IsEnum(['weight_loss', 'maintenance', 'muscle_gain'])
  objective!: string;

  @IsNumber()
  totalCalories!: number;

  @ValidateNested()
  @Type(() => MacrosDto)
  macros!: MacrosDto;

  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;


@IsOptional()
  @IsString()
  instructions?: string;

@IsOptional()
@IsString()
duration?: string;

@IsOptional()
@IsString()
difficulty?: string;
}