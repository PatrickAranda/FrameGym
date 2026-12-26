// En: apps/backend-api/src/auth/auth.service.ts

import {
  Inject,
  Injectable,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { CreateAuthDto } from './dto/create-auth.dto';
import { FIREBASE_AUTH, FIREBASE_FIRESTORE } from './auth.constants';
import { Auth } from 'firebase-admin/auth';
import { Firestore } from 'firebase-admin/firestore';
import { validateRut, formatRut } from '../utils/rut.utils';
import { MailService } from '../mail/mail.service';
import { passwordResetEmail } from '../mail/mail-templates';

/** Un correo de recuperación por dirección cada 60 s. */
const RESET_COOLDOWN_MS = 60 * 1000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly lastReset = new Map<string, number>();

  constructor(
    @Inject(FIREBASE_AUTH) private readonly firebaseAuth: Auth,
    @Inject(FIREBASE_FIRESTORE) private readonly firestore: Firestore,
    private readonly mail: MailService,
  ) {}

  /**
   * Envía el enlace para restablecer la contraseña con la plantilla de
   * FrameGym. Siempre responde lo mismo para no revelar si el correo existe.
   */
  async requestPasswordReset(rawEmail: string) {
    const email = String(rawEmail || '').trim().toLowerCase();
    const generic = {
      message:
        'Si el correo está registrado, te enviamos un enlace para restablecer tu contraseña.',
    };
    if (!email.includes('@')) {
      throw new HttpException('Ingresa un correo válido.', HttpStatus.BAD_REQUEST);
    }

    const now = Date.now();
    if (now - (this.lastReset.get(email) || 0) < RESET_COOLDOWN_MS) {
      return generic;
    }
    if (this.lastReset.size > 1000) {
      for (const [k, t] of this.lastReset) {
        if (now - t >= RESET_COOLDOWN_MS) this.lastReset.delete(k);
      }
    }
    this.lastReset.set(email, now);

    let link: string;
    try {
      link = await this.firebaseAuth.generatePasswordResetLink(email);
    } catch (err) {
      // auth/user-not-found u otro: no se revela al cliente.
      this.logger.debug(`Reset sin enlace: ${(err as Error)?.message}`);
      return generic;
    }
    await this.mail.send(passwordResetEmail({ link }), { to: email });
    return generic;
  }

  async create(createAuthDto: CreateAuthDto) {
    const { email, password, nombre, apellido, rut, 'form-per': formPer = 0 } = createAuthDto;

    if (!validateRut(rut)) {
      throw new HttpException(
        'El RUT ingresado no es válido.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const formattedRut = formatRut(rut);

    try {
      const [emailUserRecord, rutQuery] = await Promise.all([
        this.firebaseAuth.getUserByEmail(email).catch(() => null),
        this.firestore.collection('users').where('rut', '==', formattedRut).get(),
      ]);

      const rutExists = !rutQuery.empty;
      const emailExists = !!emailUserRecord;

      if (rutExists && emailExists) {
        throw new HttpException(
          `El RUT y el correo electrónico ya están registrados. Por favor, recupera tu contraseña usando el correo ${email}.`,
          HttpStatus.CONFLICT,
        );
      }

      if (rutExists) {
        const existingEmail = rutQuery.docs[0].data().email;
        throw new HttpException(
          `Este RUT ya está en uso y está asociado al correo ${existingEmail}. Por favor, inicia sesión o recupera tu cuenta con ese correo.`,
          HttpStatus.CONFLICT,
        );
      }

      if (emailExists) {
        throw new HttpException(
          `El correo electrónico ${email} ya está usado. ¿Deseas recuperar tu contraseña?`,
          HttpStatus.CONFLICT,
        );
      }

      const userRecord = await this.firebaseAuth.createUser({
        email: email,
        password: password,
        displayName: `${nombre} ${apellido}`,
      });

      const uid = userRecord.uid;
      
      const userProfile = {
        nombre,
        apellido,
        rut: formattedRut,
        email,
        fechaRegistro: new Date(),
        'form-per': formPer,
      };

      await this.firestore.collection('users').doc(uid).set(userProfile);

      // La verificación del correo ya no usa el enlace de Firebase: tras el
      // registro, el cliente inicia sesión y pide el código de 6 dígitos a
      // POST /account/email/verify/send (mismo correo y flujo que Mi Cuenta).

      return {
        uid: userRecord.uid,
        email: userRecord.email,
        nombre,
        rut: formattedRut,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      console.error('Error no controlado en AuthService:', error);
      throw new HttpException(
        'Ocurrió un error inesperado en el servidor.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
  
  // --- 👇 MÉTODO SIMPLIFICADO Y CORREGIDO 👇 ---
  async findUserByFirebaseUid(firebaseUid: string) {
    const userDocRef = this.firestore.collection('users').doc(firebaseUid);
    const userDoc = await userDocRef.get();

    if (!userDoc.exists) {
      throw new HttpException('Usuario no encontrado.', HttpStatus.NOT_FOUND);
    }

    const userData = userDoc.data();

    // Comprobación para satisfacer a TypeScript y manejar un caso improbable
    if (!userData) {
      throw new HttpException(
        'No se pudieron cargar los datos del usuario.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    // Como ahora solo se necesitan los datos principales (nombre, rut, email),
    // ya no es necesario buscar en 'personalizacion' ni en la colección 'sucursales'.
    // Simplemente devolvemos los datos del usuario.
    return userData;
  }

  // --- El resto de funciones generadas por Nest ---
  findAll() {
    return `This action returns all auth`;
  }
  findOne(id: number) {
    return `This action returns a #${id} auth`;
  }
  remove(id: number) {
    return `This action removes a #${id} auth`;
  }
}
