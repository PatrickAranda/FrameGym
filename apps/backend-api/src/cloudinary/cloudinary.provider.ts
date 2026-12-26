// /apps/backend-api/src/cloudinary/cloudinary.provider.ts
import { v2 as cloudinary } from 'cloudinary';

// Las credenciales se leen desde apps/backend-api/.env (nunca se escriben en el código).
const REQUIRED_VARS = [
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
] as const;

export const CloudinaryProvider = {
  provide: 'CLOUDINARY',
  useFactory: () => {
    const missing = REQUIRED_VARS.filter((name) => !process.env[name]);
    if (missing.length > 0) {
      console.warn(
        `[Cloudinary] Faltan variables de entorno: ${missing.join(', ')}. ` +
          'Las subidas de imágenes fallarán hasta configurarlas en apps/backend-api/.env',
      );
    }

    return cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });
  },
};
