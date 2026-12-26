'use client';

import { API_BASE_URL } from '@/lib/api-config';
import { useState, useEffect, useRef, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, deleteDoc, getDocs } from 'firebase/firestore';
import { auth } from '@/lib/firebase';
import Navbar from '@/app/components/Navbar';
import Footer from '@/app/components/Footer';
import Toast from '@/app/components/toast/Toast';
import styles from './Nutri-guia.module.css';

import {
  Search,
  Heart,
  Clock,
  ChefHat,
  Flame,
  Beef,
  Wheat,
  Droplet,
  Soup,
  FileText,
  ChevronDown,
  BookOpen,
  Check,
  Plus,
  Send,
  Salad,
  Dumbbell,
  TrendingDown,
  Scale,
  LayoutGrid,
  Mail,
  X,
  CircleCheck,
  SearchX,
  Tag,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-fetch';

const db = getFirestore(auth.app);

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

type Objective = 'all' | 'muscle_gain' | 'weight_loss' | 'maintenance';

const OBJECTIVES: Record<Exclude<Objective, 'all'>, { label: string; cls: string; icon: ReactNode }> = {
  muscle_gain: { label: 'Ganancia', cls: 'muscle', icon: <Dumbbell size={13} /> },
  weight_loss: { label: 'Pérdida', cls: 'weight', icon: <TrendingDown size={13} /> },
  maintenance: { label: 'Mantenimiento', cls: 'maint', icon: <Scale size={13} /> },
};

const objectiveKey = (o: string): Exclude<Objective, 'all'> =>
  o === 'muscle_gain' ? 'muscle_gain' : o === 'weight_loss' ? 'weight_loss' : 'maintenance';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type SendPhase = 'idle' | 'sending' | 'sent';

export default function NutriGuiaUsuarioPage() {
  const [plans, setPlans] = useState<NutritionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);

  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);

  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [objectiveFilter, setObjectiveFilter] = useState<Objective>('all');
  const [popHeart, setPopHeart] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');

  const [selectedPlans, setSelectedPlans] = useState<NutritionPlan[]>([]);
  const [customPrepTitle, setCustomPrepTitle] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [sendPhase, setSendPhase] = useState<SendPhase>('idle');
  const [sentTo, setSentTo] = useState('');
  const sentTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [toast, setToast] = useState<{ show: boolean; message: string; type: 'success' | 'error' }>({
    show: false, message: '', type: 'success'
  });

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ show: true, message, type });
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        // Se prellena con el correo de la cuenta, pero el usuario puede editarlo
        setRecipientEmail((prev) => prev || currentUser.email || '');
        fetchPlans();
        fetchFavorites(currentUser.uid);
      } else {
        setUser(null);
        fetchPlans();
        setFavorites(new Set());
      }
    });
    return () => {
      unsubscribe();
      if (sentTimer.current) clearTimeout(sentTimer.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchPlans = async () => {
    try {
      setLoading(true);
      const res = await apiFetch(`${API_BASE_URL}/nutrition`);
      const data = await res.json();
      setPlans(data);
    } catch (error) {
      console.error('Error cargando planes:', error);
      showToast('No se pudo cargar el catálogo de nutrición.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchFavorites = async (uid: string) => {
    try {
      const favRef = collection(db, 'users', uid, 'favorite_diets');
      const snapshot = await getDocs(favRef);
      setFavorites(new Set(snapshot.docs.map((d) => d.id)));
    } catch (error) {
      console.error('Error cargando favoritos', error);
    }
  };

  const toggleFavorite = async (plan: NutritionPlan) => {
    if (!user) {
      showToast('Inicia sesión para guardar favoritos.', 'error');
      return;
    }

    const isFav = favorites.has(plan.id);
    const newFavorites = new Set(favorites);
    if (isFav) newFavorites.delete(plan.id); else newFavorites.add(plan.id);
    setFavorites(newFavorites);
    if (!isFav) setPopHeart(plan.id);

    try {
      const favRef = doc(db, 'users', user.uid, 'favorite_diets', plan.id);
      if (isFav) {
        await deleteDoc(favRef);
        showToast('Eliminado de favoritos', 'success');
      } else {
        await setDoc(favRef, {
          originalPlanId: plan.id, title: plan.title,
          preview: { objective: plan.objective, totalCalories: plan.totalCalories },
          likedAt: new Date().toISOString()
        });
        showToast('Guardado en favoritos', 'success');
      }
    } catch {
      setFavorites(favorites);
      showToast('Error al actualizar favoritos', 'error');
    }
  };

  const toggleCard = (id: string) => {
    setExpandedCardId(expandedCardId === id ? null : id);
  };

  const toggleSelectPlan = (plan: NutritionPlan) => {
    const exists = selectedPlans.some((p) => p.id === plan.id);
    if (exists) {
      setSelectedPlans(selectedPlans.filter((p) => p.id !== plan.id));
      showToast('Receta removida del PDF', 'success');
    } else {
      setSelectedPlans([...selectedPlans, plan]);
      showToast('Receta adjuntada para el PDF', 'success');
    }
  };

  const handleSendPdfEmail = async () => {
    if (!user) {
      showToast('Inicia sesión para enviar el PDF a tu correo.', 'error');
      return;
    }
    const email = recipientEmail.trim();
    if (!EMAIL_RE.test(email)) {
      showToast('Ingresa un correo válido para enviar el PDF.', 'error');
      return;
    }
    if (selectedPlans.length === 0) {
      showToast('Selecciona al menos una receta para el PDF.', 'error');
      return;
    }

    setSendPhase('sending');
    try {
      const res = await apiFetch(`${API_BASE_URL}/nutrition/send-pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          customTitle: customPrepTitle || 'Mi Plan Nutricional WikiMuscle',
          recipes: selectedPlans
        })
      });

      if (!res.ok) throw new Error('Error al enviar el correo');

      // Animación de "enviado" y luego se limpia la selección
      setSentTo(email);
      setSendPhase('sent');
      showToast(`¡PDF enviado con éxito a ${email}!`, 'success');
      sentTimer.current = setTimeout(() => {
        setSelectedPlans([]);
        setCustomPrepTitle('');
        setSendPhase('idle');
      }, 2600);
    } catch (error) {
      console.error(error);
      setSendPhase('idle');
      showToast('Hubo un problema al generar o enviar el PDF.', 'error');
    }
  };

  const displayedPlans = plans.filter((plan) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      plan.title.toLowerCase().includes(term) ||
      plan.description.toLowerCase().includes(term);
    const matchesFav = showFavoritesOnly ? favorites.has(plan.id) : true;
    const matchesObjective = objectiveFilter === 'all' || objectiveKey(plan.objective) === objectiveFilter;
    return matchesSearch && matchesFav && matchesObjective;
  });

  const favCount = plans.filter((p) => favorites.has(p.id)).length;
  const emailValid = EMAIL_RE.test(recipientEmail.trim());

  return (
    <div className={styles.pageContainer}>
      <Navbar onLogout={() => auth.signOut()} />
      <main className={`${styles.contentArea} fg-page-enter`}>
        <div className={styles.bgGlow} aria-hidden="true" />
        <div className="w-full max-w-7xl mx-auto" style={{ position: 'relative' }}>

          <header className={styles.headerSection}>
            <div className={styles.headerIcon}>
              <span className={styles.headerIconRing} />
              <Salad size={34} />
            </div>
            <span className={styles.eyebrow}>WikiMuscle · Nutrición</span>
            <h1 className={styles.pageTitle}>Guía <span>Nutricional</span></h1>
            <p className={styles.subtitle}>Elige el plan perfecto para tu objetivo o arma tu PDF personalizado</p>

            <div className={styles.statsRow}>
              <span className={styles.statChip}><BookOpen size={15} /> <strong>{plans.length}</strong> recetas</span>
              <span className={styles.statChip}><Heart size={15} /> <strong>{favCount}</strong> favoritas</span>
              <span className={styles.statChip}><FileText size={15} /> <strong>{selectedPlans.length}</strong> en tu PDF</span>
            </div>

            <div className={styles.searchWrapper}>
              <Search size={20} className={styles.searchIcon} />
              <input
                type="text"
                placeholder="Buscar dieta, pollo, avena..."
                className={styles.searchInput}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <button type="button" className={styles.searchClear} onClick={() => setSearchTerm('')} aria-label="Limpiar búsqueda">
                  <X size={16} />
                </button>
              )}
            </div>

            <div className={styles.filterBar}>
              <button onClick={() => setShowFavoritesOnly(false)} className={`${styles.filterBtn} ${!showFavoritesOnly ? styles.active : ''}`}>
                <LayoutGrid size={16} /> Todos
              </button>
              <button onClick={() => setShowFavoritesOnly(true)} className={`${styles.filterBtn} ${showFavoritesOnly ? styles.active : ''}`}>
                <Heart size={16} fill={showFavoritesOnly ? 'currentColor' : 'none'} /> Mis Favoritos
                <span className={styles.filterCount}>{favCount}</span>
              </button>
            </div>

            <div className={styles.objectiveBar} role="group" aria-label="Filtrar por objetivo">
              <button
                type="button"
                className={`${styles.objectiveChip} ${objectiveFilter === 'all' ? styles.objectiveActive : ''}`}
                onClick={() => setObjectiveFilter('all')}
              >
                Todos los objetivos
              </button>
              {(Object.keys(OBJECTIVES) as Exclude<Objective, 'all'>[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`${styles.objectiveChip} ${styles[OBJECTIVES[k].cls]} ${objectiveFilter === k ? styles.objectiveActive : ''}`}
                  onClick={() => setObjectiveFilter(objectiveFilter === k ? 'all' : k)}
                >
                  {OBJECTIVES[k].icon} {OBJECTIVES[k].label}
                </button>
              ))}
            </div>
          </header>

          {loading && (
            <div aria-busy="true" aria-label="Cargando catálogo" className={styles.catalogGrid}>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="fg-skeleton" style={{ height: 380, borderRadius: 20 }} />
              ))}
            </div>
          )}

          {!loading && displayedPlans.length === 0 && (
            <div className={styles.emptyState}>
              <span className={styles.emptyIcon}><SearchX size={30} /></span>
              <p>{searchTerm ? `No hay resultados para "${searchTerm}"` : showFavoritesOnly ? 'Aún no tienes recetas favoritas.' : 'No hay planes disponibles.'}</p>
            </div>
          )}

          {!loading && (
            <div className={styles.catalogGrid}>
              {displayedPlans.map((plan, index) => {
                const isSelected = selectedPlans.some((p) => p.id === plan.id);
                const isFav = favorites.has(plan.id);
                const isOpen = expandedCardId === plan.id;
                const obj = OBJECTIVES[objectiveKey(plan.objective)];

                return (
                  <article
                    key={plan.id}
                    className={`${styles.dietCard} ${isSelected ? styles.cardSelected : ''}`}
                    style={{ animationDelay: `${Math.min(index, 8) * 70}ms` }}
                  >
                    <div className={styles.cardHeader}>
                      <div className={styles.headerTopRow}>
                        <span className={`${styles.badge} ${styles[obj.cls]}`}>
                          {obj.icon} {obj.label}
                        </span>
                        <button
                          onClick={() => toggleFavorite(plan)}
                          className={`${styles.heartBtn} ${isFav ? styles.liked : ''} ${popHeart === plan.id ? styles.heartPop : ''}`}
                          onAnimationEnd={() => setPopHeart(null)}
                          aria-label={isFav ? 'Quitar de favoritos' : 'Agregar a favoritos'}
                          aria-pressed={isFav}
                        >
                          <Heart size={18} fill={isFav ? '#ef4444' : 'none'} color={isFav ? '#ef4444' : 'currentColor'} />
                        </button>
                      </div>
                      <h4 className={styles.dietTitle}>{plan.title}</h4>

                      {(plan.duration || plan.difficulty) && (
                        <div className={styles.metaInfo}>
                          {plan.duration && <span><Clock size={14} /> {plan.duration}</span>}
                          {plan.difficulty && <span><ChefHat size={14} /> {plan.difficulty}</span>}
                        </div>
                      )}
                    </div>

                    <div className={styles.cardBody}>
                      <div className={styles.macrosHighlight}>
                        <div className={`${styles.macroItem} ${styles.macroKcal}`}>
                          <span className={styles.macroIcon}><Flame size={15} /></span>
                          <span className={styles.macroValue}>{plan.totalCalories}</span>
                          <span className={styles.macroLabel}>Kcal</span>
                        </div>
                        <div className={styles.macroItem}>
                          <span className={styles.macroIcon}><Beef size={15} /></span>
                          <span className={styles.macroValue}>{plan.macros?.protein ?? 0}g</span>
                          <span className={styles.macroLabel}>Prot</span>
                        </div>
                        <div className={styles.macroItem}>
                          <span className={styles.macroIcon}><Wheat size={15} /></span>
                          <span className={styles.macroValue}>{plan.macros?.carbs ?? 0}g</span>
                          <span className={styles.macroLabel}>Carb</span>
                        </div>
                        <div className={styles.macroItem}>
                          <span className={styles.macroIcon}><Droplet size={15} /></span>
                          <span className={styles.macroValue}>{plan.macros?.fats ?? 0}g</span>
                          <span className={styles.macroLabel}>Grasa</span>
                        </div>
                      </div>

                      <div className={styles.menuSection}>
                        <div className={`${styles.collapse} ${isOpen ? styles.collapseOpen : ''}`}>
                          <div className={styles.collapseInner}>
                            <div className={styles.ingredientsBox}>
                              <strong><Soup size={16} /> Ingredientes</strong>
                              <p>{plan.description}</p>
                            </div>
                            {plan.instructions && (
                              <div className={`${styles.ingredientsBox} ${styles.preparationBox}`}>
                                <strong><FileText size={16} /> Preparación</strong>
                                <p>{plan.instructions}</p>
                              </div>
                            )}
                          </div>
                        </div>

                        <button onClick={() => toggleCard(plan.id)} className={styles.btnToggle} aria-expanded={isOpen}>
                          <BookOpen size={16} /> {isOpen ? 'Ocultar receta' : 'Ver receta completa'}
                          <ChevronDown size={16} className={`${styles.toggleChevron} ${isOpen ? styles.toggleChevronOpen : ''}`} />
                        </button>

                        <button
                          onClick={() => toggleSelectPlan(plan)}
                          className={`${styles.btnSelectPdf} ${isSelected ? styles.btnSelected : ''}`}
                        >
                          <span key={isSelected ? 'on' : 'off'} className={styles.btnSelectIcon}>
                            {isSelected ? <Check size={16} /> : <Plus size={16} />}
                          </span>
                          {isSelected ? 'Receta adjuntada' : 'Adjuntar a mi PDF'}
                        </button>
                      </div>
                    </div>

                    {plan.tags?.length > 0 && (
                      <div className={styles.cardFooter}>
                        <Tag size={13} className={styles.footerIcon} />
                        {plan.tags.slice(0, 3).map((tag, i) => (<span key={i} className={styles.tagPill}>#{tag}</span>))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

        </div>
      </main>

      {selectedPlans.length > 0 && (
        <div className={`${styles.pdfBuilderBar} ${sendPhase === 'sent' ? styles.pdfBarSent : ''}`}>
          {sendPhase === 'sent' ? (
            <div className={styles.sentState} role="status">
              <div className={styles.sentAnim} aria-hidden="true">
                <span className={styles.sentEnvelope}><Mail size={26} /></span>
                <span className={styles.sentCheck}><CircleCheck size={30} /></span>
              </div>
              <div>
                <strong>¡Tu PDF va en camino!</strong>
                <p>Lo enviamos a <span>{sentTo}</span>. Revisa tu bandeja de entrada.</p>
              </div>
            </div>
          ) : (
            <>
              <div className={styles.pdfBuilderInfo}>
                <span key={selectedPlans.length} className={styles.pdfCountBadge}>{selectedPlans.length}</span>
                <div>
                  <strong className={styles.pdfBuilderTitle}><FileText size={16} /> Recetas listas para tu PDF</strong>
                  <p className={styles.pdfBuilderSub}>
                    {selectedPlans.length === 1 ? '1 receta adjuntada' : `${selectedPlans.length} recetas adjuntadas`}
                  </p>
                </div>
              </div>

              <div className={styles.pdfBuilderActions}>
                <label className={styles.pdfField}>
                  <span className={styles.pdfFieldLabel}>Nombre del PDF</span>
                  <span className={styles.pdfInputWrap}>
                    <FileText size={15} />
                    <input
                      type="text"
                      placeholder="Ej. Menú Semana 1"
                      value={customPrepTitle}
                      onChange={(e) => setCustomPrepTitle(e.target.value)}
                      className={styles.pdfTitleInput}
                      disabled={sendPhase === 'sending'}
                    />
                  </span>
                </label>
                <label className={styles.pdfField}>
                  <span className={styles.pdfFieldLabel}>Enviar a</span>
                  <span className={`${styles.pdfInputWrap} ${recipientEmail && !emailValid ? styles.pdfInputError : ''}`}>
                    <Mail size={15} />
                    <input
                      type="email"
                      placeholder="tu@correo.com"
                      value={recipientEmail}
                      onChange={(e) => setRecipientEmail(e.target.value)}
                      className={styles.pdfTitleInput}
                      disabled={sendPhase === 'sending'}
                      autoComplete="email"
                    />
                  </span>
                </label>
                <button
                  onClick={handleSendPdfEmail}
                  disabled={sendPhase === 'sending'}
                  className={`${styles.btnSendPdf} ${sendPhase === 'sending' ? styles.btnSending : ''}`}
                >
                  <span className={styles.planeIcon}><Send size={16} /></span>
                  {sendPhase === 'sending' ? 'Enviando…' : 'Crear PDF y enviar'}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {toast.show && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ ...toast, show: false })}
        />
      )}

      <Footer />
    </div>
  );
}
