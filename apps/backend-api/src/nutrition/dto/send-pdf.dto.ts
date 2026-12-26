import { IsString, IsEmail, IsOptional, IsArray, IsNumber, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

class MacroDto {
  @IsNumber()
  protein!: number;

  @IsNumber()
  carbs!: number;

  @IsNumber()
  fats!: number;
}

class RecipeItemDto {
  @IsString()
  id!: string;

  @IsString()
  title!: string;

  @IsString()
  description!: string;

  @IsString()
  @IsOptional()
  instructions?: string;

  @IsString()
  @IsOptional()
  duration?: string;

  @IsString()
  @IsOptional()
  difficulty?: string;

  @IsNumber()
  totalCalories!: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => MacroDto)
  macros?: MacroDto;
}

export class SendPdfDto {
  @IsEmail()
  email!: string;

  @IsString()
  @IsOptional()
  customTitle?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecipeItemDto)
  recipes!: RecipeItemDto[];
}