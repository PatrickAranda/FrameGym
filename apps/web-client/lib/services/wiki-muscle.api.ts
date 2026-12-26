import { apiFetch } from '@/lib/api-fetch';
// Ajusta esta URL si tu backend corre en otro puerto/dominio
// Make sure this points to your backend port (usually 3000 or 3001)
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export interface Exercise {
  id?: string;
  nombre: string;
  descripcion: string;
  grupoMuscular: string;
  equipamiento: string;
  mediaUrl: string;
}

export const WikiMuscleApi = {
  // Obtener todos (Admin)
  getAll: async (): Promise<Exercise[]> => {
    const res = await apiFetch(`${API_URL}/wiki-muscle/exercises`);
    if (!res.ok) throw new Error('Error al cargar ejercicios');
    return res.json();
  },

  // Obtener por grupo (Usuarios)
  getByGroup: async (group: string): Promise<Exercise[]> => {
    const res = await apiFetch(`${API_URL}/wiki-muscle/exercises/group?name=${group}`);
    if (!res.ok) throw new Error('Error al cargar ejercicios del grupo');
    return res.json();
  },

  create: async (exercise: Exercise) => {
    const res = await apiFetch(`${API_URL}/wiki-muscle/exercises`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(exercise),
    });
    
    // Si la respuesta no es OK, lanzamos error
    if (!res.ok) throw new Error('Error al crear ejercicio');
    
    // Aquí es donde fallaba antes. Ahora que el backend devuelve JSON, esto funcionará:
    return res.json(); 
  },

  // Editar (Admin)
  update: async (id: string, exercise: Partial<Exercise>) => {
    const res = await apiFetch(`${API_URL}/wiki-muscle/exercises/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(exercise),
    });
    if (!res.ok) throw new Error('Error al actualizar');
  },

  // Eliminar (Admin)
  delete: async (id: string) => {
    const res = await apiFetch(`${API_URL}/wiki-muscle/exercises/${id}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error('Error al eliminar');
  }
};