import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum SerieTipo {
  CALENTAMIENTO = 'calentamiento',
  EFECTIVA = 'efectiva',
  DROP_SET = 'drop_set',
}

export class SerieDto {
  @IsEnum(SerieTipo)
  tipo!: SerieTipo;

  @IsInt()
  @Min(0)
  reps!: number;

  @IsNumber()
  @Min(0)
  kg!: number;
}

export class RutinaItemDto {
  @IsString()
  @IsNotEmpty()
  exerciseId!: string;

  @IsString()
  @IsNotEmpty()
  nombre!: string;

  @IsString()
  @IsNotEmpty()
  grupoMuscular!: string;

  @IsString()
  @IsNotEmpty()
  equipamiento!: string;

  @IsString()
  @IsOptional()
  mediaUrl?: string;

  @IsString()
  @IsOptional()
  descripcion?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SerieDto)
  series!: SerieDto[];
}

export class CreateRutinaDto {
  @IsString()
  @IsNotEmpty()
  nombre!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RutinaItemDto)
  items!: RutinaItemDto[];
}

export class UpdateRutinaDto extends CreateRutinaDto {}

export class CreateRutinaRecomendadaDto {
  @IsString()
  @IsNotEmpty()
  nombre!: string;

  @IsString()
  @IsNotEmpty()
  descripcion!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RutinaItemDto)
  items!: RutinaItemDto[];
}

export class UpdateRutinaRecomendadaDto extends CreateRutinaRecomendadaDto {}

export class FrameBotRutinasDto {
  @IsString()
  @IsOptional()
  message?: string;

  @IsString()
  @IsOptional()
  actionType?: 'chat' | 'save_reco_to_my_rutinas' | 'send_pdf_email';

  @IsString()
  @IsOptional()
  targetId?: string;

  @IsString()
  @IsOptional()
  sourceCollection?: 'rutinas' | 'rutinas_recomendadas';

  @IsString()
  @IsOptional()
  userName?: string;
}