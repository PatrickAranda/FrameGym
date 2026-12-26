// apps/backend-api/src/tienda/tienda.controller.ts
import 'multer';
import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Req,
  Param,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  Query,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { TiendaService, type DiscountEventPayload } from './tienda.service';
import { cachedRead, TTL } from '../common/read-cache';
import { OwnerBody, OwnerParam, Public, Roles } from '../auth/access.decorators';

@Controller('tienda')
export class TiendaController {
  constructor(private readonly tiendaService: TiendaService) {}

  // ==========================================
  // 🔥 EVENTOS TEMPORALES DE DESCUENTO MASIVO
  // ==========================================

  @Public()
  @Get('discount-event')
  async getDiscountEvent() {
    return await this.tiendaService.getDiscountEvent();
  }

  @Roles('admin')
  @Post('discount-event')
  async saveDiscountEvent(@Body() body: DiscountEventPayload) {
    return await this.tiendaService.saveDiscountEvent(body);
  }

  @Roles('admin')
  @Delete('discount-event')
  async stopDiscountEvent() {
    return await this.tiendaService.stopDiscountEvent();
  }

  // ==========================================
  // 📦 ADMIN: PRODUCTOS, CATÁLOGOS Y ÓRDENES
  // ==========================================

  @Roles('admin')
  @Post('catalog')
  async createCatalog(@Body() body: any) {
    try {
      return await this.tiendaService.createCatalog(body);
    } catch {
      throw new BadRequestException('Error al crear catálogo');
    }
  }

  @Public()
  @Get('catalogs')
  async getAllCatalogs() {
    return this.tiendaService.getAllCatalogs();
  }

  @Roles('admin')
  @Post('product')
  @UseInterceptors(FileInterceptor('image'))
  async createProduct(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: any,
  ) {
    try {
      return await this.tiendaService.createProduct(body, file);
    } catch {
      throw new BadRequestException('Error al crear producto');
    }
  }

  @Public()
  @Get('products')
  async getAllProducts() {
    return this.tiendaService.getAllProducts();
  }

  @Public()
  @Get('product/:id')
  async getProductById(@Param('id') id: string) {
    return this.tiendaService.getProductById(id);
  }

  @Roles('admin')
  @Post('product/:id/update')
  @UseInterceptors(FileInterceptor('image'))
  async updateProduct(
    @Param('id') id: string,
    @Body() body: any,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.tiendaService.updateProduct(id, body, file);
  }

  @Roles('admin')
  @Delete('product/:id')
  async deleteProduct(@Param('id') id: string) {
    return this.tiendaService.deleteProduct(id);
  }

  // ==========================================
  // ⭐ RESEÑAS Y ACTIVIDAD RECIENTE
  // ==========================================

  @Roles('admin')
  @Get('activity')
  async getRecentActivity() {
    return await this.tiendaService.getRecentActivity();
  }

  @Public()
  @Get('product/:id/reviews')
  async getProductReviews(@Param('id') productId: string) {
    return this.tiendaService.getProductReviews(productId);
  }

  @OwnerBody('userId')
  @Post('product/:id/reviews')
  async addOrUpdateReview(@Param('id') productId: string, @Body() body: any) {
    return this.tiendaService.addOrUpdateReview(productId, body);
  }

  // ==========================================
  // 📋 ÓRDENES, LOGÍSTICA BLUEEXPRESS Y VALIDACIÓN QR DE RETIRO
  // ==========================================

  /** Pedidos del socio de la sesión (nunca los de otras personas). */
  @Get('orders/mine')
  async getMyOrders(
    @Req() req: { user: { uid: string; email?: string; email_verified?: boolean } },
  ) {
    const { uid, email, email_verified } = req.user;
    return await this.tiendaService.getOrdersOf(
      uid,
      email_verified ? email : undefined,
    );
  }

  @Roles('admin')
  @Get('orders')
  async getOrders() {
    return await this.tiendaService.getOrders();
  }

  @Roles('admin')
  @Patch('orders/:orderId/shipping-status')
  async updateDeliveryOrderStatus(
    @Param('orderId') orderId: string,
    @Body('shippingStatus')
    shippingStatus: 'en_preparacion' | 'enviado_blueexpress',
  ) {
    return await this.tiendaService.updateDeliveryOrderStatus(
      orderId,
      shippingStatus,
    );
  }

  @Roles('admin')
  @Post('orders/verify-qr')
  async verifyPickupQR(@Body('code') code: string) {
    return await this.tiendaService.verifyPickupQR(code);
  }

  @Roles('admin')
  @Patch('orders/:orderId/pickup')
  async markOrderPickedUp(@Param('orderId') orderId: string) {
    return await this.tiendaService.markOrderPickedUp(orderId);
  }

  // ==========================================
  // 🛒 USUARIO: CARRITO, FAVORITOS Y CHECKOUT
  // ==========================================

  @OwnerParam('userId')
  @Get('payment-method/:userId')
  async getSavedCard(@Param('userId') userId: string) {
    return await this.tiendaService.getSavedCard(userId);
  }

  @OwnerParam('userId')
  @Post('cart/:userId')
  addToCart(@Param('userId') userId: string, @Body() product: any) {
    return this.tiendaService.addToCart(userId, product);
  }

  @OwnerParam('userId')
  @Get('cart/:userId')
  getCart(@Param('userId') userId: string) {
    return this.tiendaService.getCart(userId);
  }

  @OwnerParam('userId')
  @Delete('cart/:userId/:productId')
  removeFromCart(
    @Param('userId') userId: string,
    @Param('productId') productId: string,
  ) {
    return this.tiendaService.removeFromCart(userId, productId);
  }

  @OwnerParam('userId')
  @Delete('cart/:userId/clear')
  clearCart(@Param('userId') userId: string) {
    return this.tiendaService.clearCart(userId);
  }

  @OwnerParam('userId')
  @Post('favorite/:userId')
  toggleFavorite(
    @Param('userId') userId: string,
    @Body('productId') productId: string,
  ) {
    return this.tiendaService.toggleFavorite(userId, productId);
  }

  @OwnerParam('userId')
  @Get('favorites/:userId')
  getFavorites(@Param('userId') userId: string) {
    return this.tiendaService.getFavorites(userId);
  }

  @Roles('admin')
  @Post('checkout')
  processCheckout(@Body() body: any) {
    return this.tiendaService.processCheckout(body.userId, body.email, body);
  }

  @Roles('admin')
  @Get('metrics')
  async getDashboardMetrics(@Query('period') period: string = '30d') {
    // Caché de 2 min por período: cada cambio de filtro leía todos los pedidos y usuarios.
    return await cachedRead(`metrics:${period}`, TTL.metrics, () =>
      this.tiendaService.getDashboardMetrics(period),
    );
  }

  @OwnerBody('userId')
  @Post('chatbot')
  async chatWithFrameBot(@Body() body: any) {
    return await this.tiendaService.chatWithFrameBot(body);
  }

  @Roles('admin')
  @Delete('user/:uid')
  async deleteUserAuthAndFirestore(@Param('uid') uid: string) {
    return await this.tiendaService.deleteUserFromAuthAndFirestore(uid);
  }

  @Roles('admin')
  @Post('user/:uid/toggle-status')
  async toggleUserAuthStatus(
    @Param('uid') uid: string,
    @Body() body: { inactivo: 'on' | 'off' },
  ) {
    return await this.tiendaService.toggleUserAuthStatus(uid, body.inactivo);
  }
}