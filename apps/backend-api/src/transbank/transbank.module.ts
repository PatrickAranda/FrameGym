import { Module } from '@nestjs/common';
import { TransbankController } from './transbank.controller';
import { TransbankService } from './transbank.service';
import { TiendaModule } from '../tienda/tienda.module';
import { MembershipModule } from '../membership/membership.module';

// Se importan los módulos (no se vuelven a declarar sus servicios) para que
// TiendaService y MembershipService reciban MailService y sean una sola instancia.
@Module({
  imports: [TiendaModule, MembershipModule],
  controllers: [TransbankController],
  providers: [TransbankService],
  exports: [TransbankService],
})
export class TransbankModule {}
