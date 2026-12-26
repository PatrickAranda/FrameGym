import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { AtlasOpsService } from './atlas-ops.service';

/**
 * Contexto operativo para Atlas en las vistas de admin y staff.
 * Lo consume el microservicio de Atlas (Python) reenviando el token del
 * usuario, así que el rol se valida aquí y no en el cliente.
 */
@Controller('atlas-ops')
@UseGuards(AuthGuard)
export class AtlasOpsController {
  constructor(private readonly atlasOpsService: AtlasOpsService) {}

  @Get('context')
  async getContext(@Req() req: any, @Query('sections') sections?: string) {
    return this.atlasOpsService.getContext(req.user.uid, sections);
  }
}
