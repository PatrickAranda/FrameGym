// apps/backend-api/src/membership/dto/membership.dto.ts

export class PlanDto {
  id!: string;
  name!: string;
  price!: number;
  features!: string[];
  recommended?: boolean;
  order?: number;
}

export class PaymentHistoryItemDto {
  id!: string;
  planId!: string;
  planName!: string;
  price!: number;
  paymentDate!: string;
  expirationDate!: string;
  paymentMethod!: string;
  status!: 'PAGADO' | 'RENOVACIÓN ADMIN';
}

export class UpcomingChargeDto {
  cycleNumber!: number;
  chargeDate!: string;
  expirationDate!: string;
  planName!: string;
  price!: number;
  paymentMethod?: string;
}

export class SavedCardDto {
  cardNumber!: string;
  last4!: string;
  expiry!: string;
}

export class UserBranchDto {
  sucursal!: string;
  direccion!: string;
  nextPaymentDate?: string;
  currentPlanName?: string;
  currentPlanPrice?: number;
  lastPaymentMethod?: string;
  planStartDate?: string;
  savedCard?: SavedCardDto | null;
}

export class MembershipResponseDto {
  userBranch!: UserBranchDto;
  availablePlans!: PlanDto[];
  paymentHistory!: PaymentHistoryItemDto[];
  upcomingCharges!: UpcomingChargeDto[];
}

export class SubscribeDto {
  uid!: string;
  planId!: string;
  planName!: string;
  cardNumber!: string;
  expiry?: string;
  saveCard?: boolean;
  price?: number;
}