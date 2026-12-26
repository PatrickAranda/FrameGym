import { Test, TestingModule } from '@nestjs/testing';
import { HealthToolsController } from './health-tools.controller';
import { HealthToolsService } from './health-tools.service';

describe('HealthToolsController', () => {
  let controller: HealthToolsController;
  let service: jest.Mocked<HealthToolsService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthToolsController],
      providers: [
        {
          provide: HealthToolsService,
          useValue: {
            calculateImc: jest.fn(),
            calculateCalories: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<HealthToolsController>(HealthToolsController);
    service = module.get(HealthToolsService);
  });

  describe('calculateImc', () => {
    it('should delegate to service and return IMC result', async () => {
      service.calculateImc.mockReturnValue({ imc: 23.15, message: 'Peso Normal' });
      const result = controller.calculateImc({ height: 180, weight: 75 } as any);
      expect(service.calculateImc).toHaveBeenCalledWith({ height: 180, weight: 75 });
      expect(result).toEqual({ imc: 23.15, message: 'Peso Normal' });
    });
  });

  describe('calculateCalories', () => {
    it('should delegate to service and return calories result', async () => {
      service.calculateCalories.mockReturnValue({ calories: 2682 });
      const dto = {
        gender: 'male',
        age: 30,
        weight: 75,
        height: 180,
        activityLevel: '1.55',
        goal: 'maintain',
      } as any;
      const result = controller.calculateCalories(dto);
      expect(service.calculateCalories).toHaveBeenCalledWith(dto);
      expect(result).toEqual({ calories: 2682 });
    });

    it('should propagate service errors', async () => {
      service.calculateCalories.mockImplementation(() => {
        throw new Error('Service error');
      });
      const dto = {
        gender: 'male',
        age: 30,
        weight: 75,
        height: 180,
        activityLevel: '1.55',
        goal: 'maintain',
      } as any;
      expect(() => controller.calculateCalories(dto)).toThrow('Service error');
    });
  });
});
