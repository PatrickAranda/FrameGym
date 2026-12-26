import { Test, TestingModule } from '@nestjs/testing';
import { HealthToolsService } from './health-tools.service';

describe('HealthToolsService', () => {
  let service: HealthToolsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [HealthToolsService],
    }).compile();

    service = module.get<HealthToolsService>(HealthToolsService);
  });

  describe('calculateImc', () => {
    it('should calculate BMI (IMC) correctly and categorize Peso Normal', () => {
      const res = service.calculateImc({ height: 180, weight: 75 });
      // BMI = 75 / (1.8^2) = 23.148... -> 23.15 => Peso Normal
      expect(res.imc).toBe(23.15);
      expect(res.message).toBe('Peso Normal');
    });

    it('should return Bajo Peso category for low BMI', () => {
      const res = service.calculateImc({ height: 180, weight: 55 });
      // BMI ~ 16.98 -> Bajo Peso
      expect(res.imc).toBeCloseTo(16.98, 2);
      expect(res.message).toBe('Bajo Peso');
    });

    it('should return Sobrepeso category for BMI between 25 and 29.9', () => {
      const res = service.calculateImc({ height: 170, weight: 80 });
      // BMI ~ 27.68 -> Sobrepeso
      expect(res.imc).toBeCloseTo(27.68, 2);
      expect(res.message).toBe('Sobrepeso');
    });

    it('should return Obesidad category for BMI >= 30', () => {
      const res = service.calculateImc({ height: 165, weight: 90 });
      // BMI ~ 33.06 -> Obesidad
      expect(res.imc).toBeCloseTo(33.06, 2);
      expect(res.message).toBe('Obesidad');
    });
  });

  describe('calculateCalories', () => {
    it('should calculate calories for male with maintain goal and round result', () => {
      // male, 30y, 75kg, 180cm, activity 1.55
      // BMR = 10*75 + 6.25*180 - 5*30 + 5 = 750 + 1125 - 150 + 5 = 1730
      // TDEE = 1730 * 1.55 = 2681.5 => maintain => 2682
      const res = service.calculateCalories({
        gender: 'male',
        age: 30,
        weight: 75,
        height: 180,
        activityLevel: '1.55',
        goal: 'maintain',
      });
      expect(res.calories).toBe(2682);
    });

    it('should decrease calories by 500 for lose_fast goal', () => {
      // reuse numbers above: TDEE 2681.5 -> -500 => 2181.5 -> 2182
      const res = service.calculateCalories({
        gender: 'male',
        age: 30,
        weight: 75,
        height: 180,
        activityLevel: '1.55',
        goal: 'lose_fast',
      });
      expect(res.calories).toBe(2182);
    });

    it('should increase calories by 250 for gain_slow goal', () => {
      // TDEE 2681.5 -> +250 => 2931.5 -> 2932
      const res = service.calculateCalories({
        gender: 'male',
        age: 30,
        weight: 75,
        height: 180,
        activityLevel: '1.55',
        goal: 'gain_slow',
      });
      expect(res.calories).toBe(2932);
    });

    it('should compute female BMR correctly', () => {
      // female, 28y, 60kg, 165cm, act 1.375
      // BMR = 10*60 + 6.25*165 - 5*28 - 161 = 600 + 1031.25 - 140 - 161 = 1330.25
      // TDEE = 1330.25 * 1.375 = 1829.09 -> maintain => 1829
      const res = service.calculateCalories({
        gender: 'female',
        age: 28,
        weight: 60,
        height: 165,
        activityLevel: '1.375',
        goal: 'maintain',
      });
      expect(res.calories).toBe(1829);
    });
  });
});
