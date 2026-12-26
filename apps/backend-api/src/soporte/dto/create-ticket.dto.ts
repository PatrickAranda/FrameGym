// dto/create-ticket.dto.ts
export class CreateTicketDto {
  tipo: 'Reseña' | 'Apelación' | 'Consulta' | 'Reclamo';
  titulo: string;
  descripcion: string;
}

// dto/answer-ticket.dto.ts
export class AnswerTicketDto {
  respuesta: string; // Aquí llega el mensaje (sea automático o escrito)
}
