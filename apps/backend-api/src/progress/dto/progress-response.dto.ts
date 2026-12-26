export class UserStatsDto {
  peso: number;
  estatura: number;
  imc: number;
  grasaCorporal: string;
  objetivo: string; // <--- AGREGAR ESTO PARA QUE COINCIDA
}

export class ProgressGalleryItemDto {
  id: string;
  url: string;
  date: Date;
}

export class ProgressResponseDto {
  profile: {
    nombre: string;
    photoUrl: string | null;
    miembroDesde: string;
    sucursal: {
      nombre: string;
      direccion: string;
    } | null;
  };
  // Ahora puedes usar el tipo UserStatsDto directamente si quieres, o dejarlo explícito como lo tienes
  stats: UserStatsDto; 
  
  gallery: ProgressGalleryItemDto[]; // Mejor usar el tipo específico en vez de any[]
}
