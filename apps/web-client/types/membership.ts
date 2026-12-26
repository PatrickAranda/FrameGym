export interface PlanDto {
  id: string;
  name: string;
  price: number;
  features: string[];
  recommended?: boolean;
}

export interface UserBranchDto {
  sucursal: string;
  direccion: string;
  nextPaymentDate?: string;
}

export interface MembershipResponseDto {
  userBranch: UserBranchDto;
  availablePlans: PlanDto[];
}