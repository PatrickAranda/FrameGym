import { Injectable } from '@nestjs/common';
import { CalculateImcDto } from './dto/calculate-imc.dto';
import { CalculateCaloriesDto } from './dto/calculate-calories.dto';

@Injectable()
export class HealthToolsService {
  calculateImc(calculateImcDto: CalculateImcDto) {
    const { height, weight } = calculateImcDto;
    const heightInMeters = height / 100;
    const imc = weight / (heightInMeters * heightInMeters);
    const roundedImc = parseFloat(imc.toFixed(2));

    let message = '';
    if (roundedImc < 18.5) {
      message = 'Bajo Peso';
    } else if (roundedImc >= 18.5 && roundedImc <= 24.9) {
      message = 'Peso Normal';
    } else if (roundedImc >= 25 && roundedImc <= 29.9) {
      message = 'Sobrepeso';
    } else {
      message = 'Obesidad';
    }

    return { imc: roundedImc, message };
  }

  // --- MÉTODO AÑADIDO ---
  calculateCalories(calculateCaloriesDto: CalculateCaloriesDto) {
    const { gender, age, weight, height, activityLevel, goal } = calculateCaloriesDto;

    // 1. Tasa Metabólica Basal (Fórmula de Mifflin-St Jeor)
    let bmr: number;
    if (gender === 'male') {
      bmr = 10 * weight + 6.25 * height - 5 * age + 5;
    } else {
      bmr = 10 * weight + 6.25 * height - 5 * age - 161;
    }

    // 2. Gasto Energético Diario Total (TDEE)
    const tdee = bmr * parseFloat(activityLevel);

    // 3. Calorías Finales según el Objetivo
    let finalCalories: number;
    switch (goal) {
      case 'lose_fast':
        finalCalories = tdee - 500;
        break;
      case 'lose_slow':
        finalCalories = tdee - 250;
        break;
      case 'maintain':
        finalCalories = tdee;
        break;
      case 'gain_slow':
        finalCalories = tdee + 250;
        break;
      case 'gain_fast':
        finalCalories = tdee + 500;
        break;
      default:
        finalCalories = tdee;
    }

    // 4. Devolver las calorías redondeadas
    return { calories: Math.round(finalCalories) };
  }
}
