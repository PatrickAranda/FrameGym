'use client';

import { API_BASE_URL } from '@/lib/api-config';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '@/lib/firebase'; 
import NavbarAdmin from '@/app/components/NavbarAdmin';
import { FiHeart as AdmTitleIcon } from 'react-icons/fi';
import { SkeletonCards } from '@/app/admin/_components/AdminSkeleton';
import Toast from '@/app/components/toast/Toast'; 
import FancySelect from '@/app/components/ui/FancySelect';
import styles from './Nutriguia.module.css';
import { apiFetch } from '@/lib/api-fetch';

interface NutritionPlan {
  id: string;
  title: string;
  description: string;
  instructions?: string;
  objective: string;
  duration?: string;
  difficulty?: string;
  totalCalories: number;
  macros: {
    protein: number;
    carbs: number;
    fats: number;
  };
  tags: string[];
}

export default function NutritionPage() {
  const router = useRouter();
  
  const [plans, setPlans] = useState<NutritionPlan[]>([]);
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [ingredients, setIngredients] = useState<string[]>(['', '', '', '', '']);
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);

  const [toast, setToast] = useState<{ show: boolean; message: string; type: 'success' | 'error' }>({
    show: false, message: '', type: 'success'
  });
  const [deleteConfirmationId, setDeleteConfirmationId] = useState<string | null>(null);
  const [plansLoading, setPlansLoading] = useState(true);

  const [formData, setFormData] = useState({
    title: '',
    objective: 'muscle_gain',
    duration: '15-30 min',
    difficulty: 'Fácil',
    instructions: '',
    totalCalories: 0,
    protein: 0,
    carbs: 0,
    fats: 0,
    tags: ''
  });

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ show: true, message, type });
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      if (u) {
        setUser(u);
        fetchPlans();
      }
    });
    return () => unsubscribe();
  }, []);

  const handleIngredientChange = (idx: number, val: string) => {
    const newIng = [...ingredients];
    newIng[idx] = val;
    setIngredients(newIng);
  };

  const toggleCard = (id: string) => {
    setExpandedCardId(expandedCardId === id ? null : id);
  };
  
  const fetchPlans = async () => {
    try {
      const res = await apiFetch(`${API_BASE_URL}/nutrition`);
      const data = await res.json();
      setPlans(data);
    } catch (e) {
      console.error(e);
      showToast('Error cargando planes nutricionales', 'error');
    } finally {
      setPlansLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return showToast("No autorizado", "error");
    setLoading(true);

    try {
      const token = await user.getIdToken();
      
      const desc = ingredients
        .filter(i => i.trim() !== '')
        .map((i, x) => `${x + 1}. ${i}`)
        .join('\n');

      const payload = {
        title: formData.title,
        description: desc,
        instructions: formData.instructions,
        objective: formData.objective,
        duration: formData.duration,
        difficulty: formData.difficulty,
        totalCalories: Number(formData.totalCalories),
        macros: {
          protein: Number(formData.protein),
          carbs: Number(formData.carbs),
          fats: Number(formData.fats)
        },
      };
      
      const url = isEditing 
        ? `${API_BASE_URL}/nutrition/${currentId}` 
        : `${API_BASE_URL}/nutrition`;
      
      const method = isEditing ? 'PUT' : 'POST';
      
      const res = await apiFetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) throw new Error('Error en backend');

      showToast(isEditing ? 'Plan actualizado correctamente' : 'Plan creado correctamente', 'success');
      resetForm();
      fetchPlans();
    } catch (e) {
      console.error(e);
      showToast('Error al guardar el plan', 'error');
    } finally {
      setLoading(false);
    }
  };

  const requestDelete = (id: string) => {
    setDeleteConfirmationId(id);
  };

  const confirmDelete = async () => {
    if (!deleteConfirmationId || !user) return;

    try {
      const token = await user.getIdToken();
      const res = await apiFetch(`${API_BASE_URL}/nutrition/${deleteConfirmationId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (!res.ok) throw new Error('Falló el borrado');
      
      fetchPlans(); 
      showToast("Receta eliminada correctamente", "success");
    } catch (e) {
      console.error(e);
      showToast("Error al eliminar", "error");
    } finally {
        setDeleteConfirmationId(null);
    }
  };

  const handleEditClick = (plan: NutritionPlan) => {
    setIsEditing(true);
    setCurrentId(plan.id);

    const loadedIng = ['','','','',''];
    if (plan.description) {
        plan.description.split('\n').forEach((l, i) => {
            if (i < 5) loadedIng[i] = l.replace(/^\d+\.\s*/, '');
        });
    }
    setIngredients(loadedIng);

    setFormData({
      title: plan.title,
      objective: plan.objective,
      duration: plan.duration || '15-30 min',
      difficulty: plan.difficulty || 'Fácil',
      instructions: plan.instructions || '',
      totalCalories: plan.totalCalories,
      protein: plan.macros.protein,
      carbs: plan.macros.carbs,
      fats: plan.macros.fats,
      tags: plan.tags ? plan.tags.join(', ') : ''
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetForm = () => {
    setIsEditing(false);
    setCurrentId(null);
    setIngredients(['','','','','']);
    setFormData({
      title: '',
      objective: 'muscle_gain',
      duration: '15-30 min',
      difficulty: 'Fácil',
      instructions: '',
      totalCalories: 0, protein: 0, carbs: 0, fats: 0, tags: ''
    });
  };

  return (
    <div className={styles.adminLayout}>
      <NavbarAdmin onLogout={() => router.push('/login')} />

      <div className={styles.mainViewport}>
        <header className={styles.topHeader}>
          <div className="adm-title-row">
            <span className="adm-title-icon" aria-hidden="true">
              <AdmTitleIcon size={22} />
            </span>
            <div className={styles.greetingBlock}>
              <span className={styles.greetingSub}>Módulo de Nutrición y Dietas</span>
              <h1 className={styles.greetingTitle}>Gestión de Nutrición</h1>
            </div>
          </div>
        </header>

        <main className={`${styles.dashboardContent} fg-page-enter`}>
          <div className={styles.gridContainer}>
            
            {/* --- 1. FORMULARIO VERTICAL COMPACTO --- */}
            <div className={styles.formCard}>
              <div className={styles.cardHeader}>
                <h2>{isEditing ? '✏️ Editando' : '➕ Nuevo Plan'}</h2>
                {isEditing && <span onClick={resetForm} className={styles.cancelLink}>Cancelar</span>}
              </div>

              <div className={styles.formBody}>
                <form onSubmit={handleSave} className={styles.denseGrid}>
                  
                  <div className={`${styles.formGroup} ${styles.span2}`}>
                    <label className={styles.label}>Título</label>
                    <input type="text" placeholder="Ej: Cena Keto" required className={styles.input}
                      value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} />
                  </div>
                  
                  <div className={styles.formGroup}>
                      <label className={styles.label}>Objetivo</label>
                      <FancySelect
                        size="md"
                        value={formData.objective}
                        onChange={(v) => setFormData({...formData, objective: v})}
                        options={[
                          { value: 'muscle_gain', label: 'Ganar Músculo', text: 'Ganar Músculo' },
                          { value: 'weight_loss', label: 'Bajar Peso', text: 'Bajar Peso' },
                          { value: 'maintenance', label: 'Mantener Peso', text: 'Mantener Peso' },
                        ]}
                      />
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.label}>Tiempo</label>
                    <FancySelect
                      size="md"
                      value={formData.duration}
                      onChange={(v) => setFormData({...formData, duration: v})}
                      options={[
                        { value: '< 15 min', label: '< 15m', text: '< 15m' },
                        { value: '15-30 min', label: '15-30m', text: '15-30m' },
                        { value: '30-60 min', label: '30-60m', text: '30-60m' },
                        { value: '> 1 hora', label: '+ 1h', text: '+ 1h' },
                      ]}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.label}>Nivel</label>
                    <FancySelect
                      size="md"
                      value={formData.difficulty}
                      onChange={(v) => setFormData({...formData, difficulty: v})}
                      options={[
                        { value: 'Fácil', label: 'Fácil', text: 'Fácil' },
                        { value: 'Media', label: 'Media', text: 'Media' },
                        { value: 'Difícil', label: 'Difícil', text: 'Difícil' },
                      ]}
                    />
                  </div>

                  <div className={`${styles.span2} ${styles.macrosRow}`}>
                        <div className={styles.macroCol}>
                           <label className={styles.macroLabel}>KCAL</label>
                           <input type="number" required className={styles.macroInput} value={formData.totalCalories} onChange={e => setFormData({...formData, totalCalories: Number(e.target.value)})} />
                        </div>
                        <div className={styles.macroCol}>
                           <label className={styles.macroLabel}>PROT</label>
                           <input type="number" className={styles.macroInput} value={formData.protein} onChange={e => setFormData({...formData, protein: Number(e.target.value)})} />
                        </div>
                        <div className={styles.macroCol}>
                           <label className={styles.macroLabel}>CARB</label>
                           <input type="number" className={styles.macroInput} value={formData.carbs} onChange={e => setFormData({...formData, carbs: Number(e.target.value)})} />
                        </div>
                        <div className={styles.macroCol}>
                           <label className={styles.macroLabel}>FAT</label>
                           <input type="number" className={styles.macroInput} value={formData.fats} onChange={e => setFormData({...formData, fats: Number(e.target.value)})} />
                        </div>
                  </div>

                  <div className={`${styles.formGroup} ${styles.span2}`}>
                    <label className={styles.label}>Ingredientes (5 Máx)</label>
                    {ingredients.map((ing, i) => (
                        <input key={i} type="text" placeholder={`#${i + 1}`} className={styles.input} style={{marginBottom:'2px'}}
                            value={ing} onChange={(e) => handleIngredientChange(i, e.target.value)} required={i === 0} />
                    ))}
                  </div>

                  <div className={`${styles.formGroup} ${styles.span2}`}>
                    <label className={styles.label}>Instrucciones</label>
                    <textarea className={styles.textarea} placeholder="Preparación paso a paso..."
                      value={formData.instructions} onChange={e => setFormData({...formData, instructions: e.target.value})} />
                  </div>

                  <div className={styles.span2}>
                      <button type="submit" disabled={loading} className={`${styles.submitBtn} ${isEditing ? styles.editing : ''}`}>
                        {loading ? '...' : (isEditing ? 'Actualizar' : 'Guardar')}
                      </button>
                  </div>

                </form>
              </div>
            </div>

            {/* --- 2. LISTA DE DIETAS --- */}
            <div className={styles.listContainer}>
              <h3 className={styles.listTitle}>Catálogo ({plans.length})</h3>
              
              {plansLoading && plans.length === 0 && <SkeletonCards count={3} media={false} />}
              {plans.map((plan) => (
                <div key={plan.id} className={styles.dietCard}>
                    <div className={styles.cardMain}>
                      <div className={styles.cardHeaderItem}>
                        <h4 className={styles.dietTitle}>{plan.title}</h4>
                        <span className={`${styles.badge} ${plan.objective === 'muscle_gain' ? styles.muscle : plan.objective === 'weight_loss' ? styles.weight : styles.maint}`}>
                          {plan.objective === 'muscle_gain' ? 'Ganancia Muscular' : plan.objective === 'weight_loss' ? 'Perdida de Peso' : 'Mantenimiento'}
                        </span>
                      </div>
                      
                      <div className={styles.metaInfo}>
                          {plan.duration} • {plan.difficulty}
                      </div>
                      
                      {expandedCardId === plan.id ? (
                         <div className={styles.ingredientsPreview}>
                           <strong>🥘 Ingredientes:</strong><br/>
                           {plan.description}
                           {plan.instructions && (
                               <><br/><br/><strong>📝 Preparación:</strong><br/>{plan.instructions}</>
                           )}
                         </div>
                      ) : (
                         <p style={{fontSize:'0.75rem', color:'var(--fg-text-muted)', marginBottom:'5px'}}>
                            {plan.description ? plan.description.split('\n').length : 0} ingredientes...
                         </p>
                      )}

                      <button onClick={() => toggleCard(plan.id)} className={styles.btnToggle}>
                          {expandedCardId === plan.id ? '⬆ Ocultar Detalle' : '📜 Ver Detalle'}
                      </button>

                      <div className={styles.chipsRow}>
                        <span className={styles.chip}>🔥 {plan.totalCalories} kcal</span>
                        <span className={styles.chip}>P: {plan.macros?.protein}g</span>
                        <span className={styles.chip}>C: {plan.macros?.carbs}g</span>
                        <span className={styles.chip}>G: {plan.macros?.fats}g</span>
                      </div>
                    </div>

                    <div className={styles.actions}>
                      <button onClick={() => handleEditClick(plan)} className={`${styles.btnAction} ${styles.btnEdit}`}>Editar</button>
                      <button onClick={() => requestDelete(plan.id)} className={`${styles.btnAction} ${styles.btnDelete}`}>Borrar</button>
                    </div>
                </div>
              ))}
            </div>

          </div>
        </main>
      </div>

      {toast.show && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ ...toast, show: false })}
        />
      )}

      {deleteConfirmationId && (
        <div className={styles.confirmOverlay}>
          <div className={styles.confirmCard}>
            <h3 style={{marginTop: 0, color: 'var(--fg-text)', fontSize: '1.15rem'}}>¿Eliminar Receta?</h3>
            <p style={{color: 'var(--fg-text-muted)', marginBottom: '1.5rem', lineHeight: '1.5', fontSize: '0.9rem'}}>
              ¿Estás seguro de eliminar esta receta permanentemente de la base de datos?
            </p>
            <div style={{display: 'flex', gap: '10px', justifyContent: 'center'}}>
              <button 
                onClick={() => setDeleteConfirmationId(null)}
                className={styles.confirmCancelBtn}
              >
                Cancelar
              </button>
              <button 
                onClick={confirmDelete}
                className={styles.confirmDangerBtn}
              >
                Sí, Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}