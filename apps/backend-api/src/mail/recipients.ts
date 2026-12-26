import type { Firestore } from 'firebase-admin/firestore';
import { TtlCache } from './ttl-cache';

export interface MemberContact {
  email: string;
  /** Solo los campos que sirven para saber la sede del socio. */
  data: Record<string, any>;
}

/**
 * Directorio de correos de socios compartido por anuncios y avisos de clases.
 *
 * Antes cada aviso (crear, iniciar, cancelar o cerrar una clase, publicar un
 * anuncio) leía la colección `users` completa. Ahora se lee una vez cada
 * 10 minutos, con `select()` para traer solo correo y sede.
 */
const contacts = new TtlCache<MemberContact[]>(10 * 60 * 1000);

export function loadMemberContacts(db: Firestore): Promise<MemberContact[]> {
  return contacts.get('members', async () => {
    const snap = await db
      .collection('users')
      .select(
        'email',
        'sucursal',
        'sucursalId',
        'branchId',
        'comuna',
        'personalizacion',
        'medidas',
      )
      .get();
    const out: MemberContact[] = [];
    snap.forEach((doc) => {
      const data = doc.data() || {};
      const email = typeof data.email === 'string' ? data.email.trim() : '';
      if (email.includes('@')) out.push({ email, data });
    });
    return out;
  });
}
