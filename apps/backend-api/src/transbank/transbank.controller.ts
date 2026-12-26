import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { TransbankService } from './transbank.service';
import { OwnerBody, Public, Roles } from '../auth/access.decorators';

@Controller('transbank')
export class TransbankController {
  constructor(private readonly transbankService: TransbankService) {}

  @OwnerBody('uid')
  @Post('membership/create')
  async createMembershipTx(
    @Body()
    body: {
      uid: string;
      planId: string;
      planName: string;
      price: number;
      returnUrl: string;
    },
  ) {
    return await this.transbankService.createMembershipTransaction(body);
  }

  @OwnerBody('userId')
  @Post('store/create')
  async createStoreTx(
    @Body()
    body: {
      userId: string;
      email: string;
      deliveryMethod: 'pickup' | 'delivery';
      shippingAddress: any;
      pickupBranch?: any;
      returnUrl: string;
    },
  ) {
    return await this.transbankService.createStoreTransaction(body);
  }

  @Public()
  @Post('commit')
  async commitTx(@Body('token_ws') tokenWs: string) {
    return await this.transbankService.commitTransaction(tokenWs);
  }

  @Roles('admin')
  @Get('status/:token')
  async getStatus(@Param('token') token: string) {
    return await this.transbankService.getTransactionStatus(token);
  }
}