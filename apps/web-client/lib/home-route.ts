// A dónde mandar a un usuario con sesión iniciada, con las mismas reglas del login:
// staff/coach → panel staff; formulario personalizado hecho → dashboard; si no → formulario.

import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';

export async function homeRouteFor(uid: string): Promise<string> {
  if (auth.currentUser?.email?.toLowerCase() === 'framegymcorp@gmail.com') {
    return '/admin/verificacion';
  }
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return '/form-per';
    const data = snap.data();
    const role = String(data['role'] || data['rol'] || '').toLowerCase().trim();
    if (role === 'staff' || role === 'coach' || role === 'entrenador') return '/staff/dashboard';
    return data['form-per'] === 1 ? '/dashboard' : '/form-per';
  } catch {
    return '/dashboard';
  }
}
