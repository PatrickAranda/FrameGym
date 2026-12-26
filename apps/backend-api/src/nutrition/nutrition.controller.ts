import { Controller, Get, Post, Body, Param, Put, Delete } from '@nestjs/common';
import { NutritionService, type SendPdfDto } from './nutrition.service';
import { CreateNutritionPlanDto } from './dto/create-nutrition-plan.dto';
import { Public, Roles } from '../auth/access.decorators';

@Controller('nutrition')
export class NutritionController {
  constructor(private readonly nutritionService: NutritionService) {}

  @Roles('admin')
  @Post()
  create(@Body() createNutritionPlanDto: CreateNutritionPlanDto) {
    return this.nutritionService.create(createNutritionPlanDto);
  }

  @Public()
  @Get()
  findAll() {
    return this.nutritionService.findAll();
  }

  @Post('send-pdf')
  sendPdf(@Body() sendPdfDto: SendPdfDto) {
    return this.nutritionService.generateAndSendPdf(sendPdfDto);
  }

  @Public()
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.nutritionService.findOne(id);
  }

  @Roles('admin')
  @Put(':id')
  update(@Param('id') id: string, @Body() updateData: any) {
    return this.nutritionService.update(id, updateData);
  }

  @Roles('admin')
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.nutritionService.remove(id);
  }
}