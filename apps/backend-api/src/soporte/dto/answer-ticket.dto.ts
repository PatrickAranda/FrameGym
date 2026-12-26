import { IsString, IsNotEmpty } from 'class-validator';

export class AnswerTicketDto {
  @IsString()
  @IsNotEmpty()
  respuesta: string;
}
