'use client';

import { API_BASE_URL } from '@/lib/api-config';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import NavbarAdmin from '../../components/NavbarAdmin';
import { FiShoppingBag as AdmTitleIcon } from 'react-icons/fi';
import AdminSkeleton from '@/app/admin/_components/AdminSkeleton';
import Toast from '../../components/toast/Toast';
import FancySelect from '@/app/components/ui/FancySelect';
import styles from './Tienda.module.css';
import {
  FiTag,
  FiPlus,
  FiSearch,
  FiZap,
  FiPercent,
  FiCalendar,
  FiEdit2,
  FiTrash2,
  FiX,
  FiCheckSquare,
} from 'react-icons/fi';
import { apiFetch } from '@/lib/api-fetch';

const API_URL = `${API_BASE_URL}/tienda`;

const PREDEFINED_TAGS = [
  'Proteínas',
  'Ganador de masa',
  'Creatinas',
  'Pre-entreno',
  'Magnesio',
  'Vitaminas',
  'Suplementos',
  'Insumos',
  'Bebidas Deportivas',
  'Bebidas Energéticas',
  'Muñequeras',
  'Straps',
  'Guantes',
  'Cinturones',
  'Bandas Elásticas',
  'Combos',
  'Promos',
];

const EVENT_NAMES = [
  'Black Friday FrameGym',
  'CyberGym Week',
  'Flash Sale Fitness',
  'Aniversario FrameGym',
  'Liquidación de Temporada',
  'Especial Verano Shred',
];

const formatPriceCLP = (value: number | string) => {
  const numberValue = typeof value === 'string' ? parseInt(value, 10) : value;
  if (!numberValue || isNaN(numberValue)) return '$0';
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    minimumFractionDigits: 0,
  }).format(numberValue);
};

export default function AdminProductosPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'products' | 'event' | 'catalogs'>(
    'products',
  );
  const [loading, setLoading] = useState(false);

  const [productsList, setProductsList] = useState<any[]>([]);
  const [catalogsList, setCatalogsList] = useState<any[]>([]);

  // Filtros del Administrador de Productos (igual a tienda de usuario pero sin slider de precio)
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todos');

  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteConfirmationId, setDeleteConfirmationId] = useState<
    string | null
  >(null);

  const [productForm, setProductForm] = useState({
    name: '',
    description: '',
    price: '',
    discount: '0',
    stock: '',
    catalogId: '',
    tags: [] as string[],
  });
  const [customTagInput, setCustomTagInput] = useState('');
  const [catalogForm, setCatalogForm] = useState({ name: '', description: '' });

  // Estado del Evento Masivo de Descuento Temporal
  const [activeEventData, setActiveEventData] = useState<any>(null);
  const [eventForm, setEventForm] = useState({
    eventName: EVENT_NAMES[0],
    discountPercent: 20,
    startTime: new Date().toISOString().slice(0, 16),
    endTime: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 16),
    productIds: [] as string[],
    active: true,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [toast, setToast] = useState<{
    show: boolean;
    message: string;
    type: 'success' | 'error';
  }>({
    show: false,
    message: '',
    type: 'success',
  });

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ show: true, message, type });
  };

  const [initialLoading, setInitialLoading] = useState(true);

  useEffect(() => {
    Promise.allSettled([fetchProducts(), fetchCatalogs(), fetchDiscountEvent()]).finally(() =>
      setInitialLoading(false),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchProducts = async () => {
    try {
      const res = await apiFetch(`${API_URL}/products`);
      if (res.ok) {
        setProductsList(await res.json());
      }
    } catch (error) {
      console.error('Error cargando productos', error);
    }
  };

  const fetchCatalogs = async () => {
    try {
      const res = await apiFetch(`${API_URL}/catalogs`);
      if (res.ok) {
        setCatalogsList(await res.json());
      }
    } catch (error) {
      console.error('Error cargando catálogos', error);
    }
  };

  const fetchDiscountEvent = async () => {
    try {
      const res = await apiFetch(`${API_URL}/discount-event`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.eventName) {
          setActiveEventData(data);
          setEventForm({
            eventName: data.eventName,
            discountPercent: Number(data.discountPercent || 20),
            startTime: (data.startTime || '').slice(0, 16),
            endTime: (data.endTime || '').slice(0, 16),
            productIds: Array.isArray(data.productIds) ? data.productIds : [],
            active: Boolean(data.active),
          });
        }
      }
    } catch (e) {
      console.error('Error cargando evento:', e);
    }
  };

  const toggleTag = (tag: string) => {
    setProductForm((prev) => {
      const exists = prev.tags.includes(tag);
      const updatedTags = exists
        ? prev.tags.filter((t) => t !== tag)
        : [...prev.tags, tag];
      return { ...prev, tags: updatedTags };
    });
  };

  const handleAddCustomTag = () => {
    const clean = customTagInput.trim();
    if (!clean) return;
    if (!productForm.tags.includes(clean)) {
      setProductForm((prev) => ({ ...prev, tags: [...prev.tags, clean] }));
    }
    setCustomTagInput('');
  };

  const handleCreateOrUpdateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const formData = new FormData();
    formData.append('name', productForm.name);
    formData.append('description', productForm.description);
    formData.append('price', productForm.price);
    formData.append('discount', productForm.discount || '0');
    formData.append('stock', productForm.stock);
    formData.append('catalogId', productForm.catalogId);
    formData.append('tags', JSON.stringify(productForm.tags));

    if (fileInputRef.current?.files?.[0]) {
      formData.append('image', fileInputRef.current.files[0]);
    }

    try {
      const url = isEditing
        ? `${API_URL}/product/${editingId}/update`
        : `${API_URL}/product`;
      const res = await apiFetch(url, {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) throw new Error(`Error ${res.status}`);

      showToast(
        isEditing
          ? '¡Producto actualizado correctamente!'
          : '¡Producto creado con éxito!',
        'success',
      );
      resetProductForm();
      fetchProducts();
    } catch (error: any) {
      showToast(`Error: ${error.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  const startEditing = (prod: any) => {
    setActiveTab('products');
    setIsEditing(true);
    setEditingId(prod.id);
    const cleanPrice = prod.originalPrice
      ? String(Math.floor(Number(prod.originalPrice)))
      : prod.price
      ? String(Math.floor(Number(prod.price)))
      : '';

    setProductForm({
      name: prod.name || '',
      description: prod.description || '',
      price: cleanPrice,
      discount: String(prod.discount ?? 0),
      stock: String(prod.stock ?? 0),
      catalogId: prod.catalogId || '',
      tags: Array.isArray(prod.tags) ? prod.tags : [],
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetProductForm = () => {
    setProductForm({
      name: '',
      description: '',
      price: '',
      discount: '0',
      stock: '',
      catalogId: '',
      tags: [],
    });
    setCustomTagInput('');
    setIsEditing(false);
    setEditingId(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const confirmDelete = async () => {
    if (!deleteConfirmationId) return;
    try {
      await apiFetch(`${API_URL}/product/${deleteConfirmationId}`, {
        method: 'DELETE',
      });
      showToast('Producto eliminado correctamente', 'success');
      fetchProducts();
    } catch {
      showToast('Error eliminando el producto', 'error');
    } finally {
      setDeleteConfirmationId(null);
    }
  };

  const handleSaveDiscountEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (eventForm.productIds.length === 0) {
      showToast(
        'Selecciona al menos 1 producto para aplicar el evento de descuento.',
        'error',
      );
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch(`${API_URL}/discount-event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...eventForm, active: true }),
      });

      if (!res.ok) throw new Error('Error guardando evento');
      const saved = await res.json();
      setActiveEventData(saved);
      showToast(
        `¡Evento "${eventForm.eventName}" (${eventForm.discountPercent}% OFF) activado!`,
        'success',
      );
      fetchProducts();
    } catch {
      showToast('No se pudo activar el evento masivo', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleStopDiscountEvent = async () => {
    setLoading(true);
    try {
      await apiFetch(`${API_URL}/discount-event`, { method: 'DELETE' });
      setActiveEventData(null);
      setEventForm((prev) => ({ ...prev, active: false }));
      showToast('Evento de descuento finalizado.', 'success');
      fetchProducts();
    } catch {
      showToast('Error al detener el evento', 'error');
    } finally {
      setLoading(false);
    }
  };

  const toggleProductInEvent = (prodId: string) => {
    setEventForm((prev) => {
      const exists = prev.productIds.includes(prodId);
      return {
        ...prev,
        productIds: exists
          ? prev.productIds.filter((id) => id !== prodId)
          : [...prev.productIds, prodId],
      };
    });
  };

  const selectAllProductsForEvent = () => {
    if (eventForm.productIds.length === productsList.length) {
      setEventForm((prev) => ({ ...prev, productIds: [] }));
    } else {
      setEventForm((prev) => ({
        ...prev,
        productIds: productsList.map((p) => p.id),
      }));
    }
  };

  const handleCreateCatalog = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiFetch(`${API_URL}/catalog`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(catalogForm),
      });
      if (!res.ok) throw new Error('Error creando catálogo');
      showToast('¡Catálogo creado!', 'success');
      setCatalogForm({ name: '', description: '' });
      fetchCatalogs();
    } catch (error: any) {
      showToast(`Error: ${error.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  const normalizeText = (str: string) =>
    (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  const filteredInventory = useMemo(() => {
    return productsList.filter((prod) => {
      if (searchQuery.trim()) {
        const q = normalizeText(searchQuery);
        const matchName = normalizeText(prod.name).includes(q);
        const matchDesc = normalizeText(prod.description).includes(q);
        const matchTag =
          Array.isArray(prod.tags) &&
          prod.tags.some((t: string) => normalizeText(t).includes(q));
        if (!matchName && !matchDesc && !matchTag) return false;
      }

      if (selectedCategory !== 'Todos') {
        const catNorm = normalizeText(selectedCategory);
        const hasTag =
          Array.isArray(prod.tags) &&
          prod.tags.some((t: string) => normalizeText(t) === catNorm);
        const singularRoot = catNorm.endsWith('s')
          ? catNorm.slice(0, -1)
          : catNorm;
        const nameMatch = normalizeText(prod.name).includes(singularRoot);
        const isPromo =
          (catNorm === 'combos' || catNorm === 'promos') &&
          (Number(prod.effectiveDiscount || prod.discount || 0) > 0 ||
            normalizeText(prod.name).includes('pack') ||
            normalizeText(prod.name).includes('+'));
        if (!hasTag && !nameMatch && !isPromo) return false;
      }

      return true;
    });
  }, [productsList, searchQuery, selectedCategory]);

  if (initialLoading) {
    return (
      <AdminSkeleton
        label="Cargando productos"
        sub="Tienda y Logística › Catálogo e Inventario"
        title="Gestión de Productos y Eventos de Descuento"
        icon={AdmTitleIcon}
        layout="split"
      />
    );
  }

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
              <span className={styles.greetingSub}>
                Tienda y Logística › Catálogo e Inventario
              </span>
              <h1 className={styles.greetingTitle}>
                Gestión de Productos y Eventos de Descuento
              </h1>
            </div>
          </div>

          {activeEventData?.isCurrentlyActive && (
            <div className={styles.activeEventTopPill}>
              <FiZap size={15} />
              <span>
                EVENTO ACTIVO: <strong>{activeEventData.eventName}</strong> (-
                {activeEventData.discountPercent}% OFF)
              </span>
            </div>
          )}
        </header>

        <main className={`${styles.dashboardContent} fg-page-enter`}>
          {/* TABS SUPERIORES */}
          <div className={styles.tabs}>
            <button
              type="button"
              className={activeTab === 'products' ? styles.activeTab : ''}
              onClick={() => setActiveTab('products')}
            >
              Formulario de Productos
            </button>
            <button
              type="button"
              className={activeTab === 'event' ? styles.activeTab : ''}
              onClick={() => setActiveTab('event')}
            >
              <FiZap style={{ marginRight: 6, verticalAlign: 'middle' }} />
              Evento Masivo de Descuento
            </button>
            <button
              type="button"
              className={activeTab === 'catalogs' ? styles.activeTab : ''}
              onClick={() => setActiveTab('catalogs')}
            >
              Catálogos
            </button>
          </div>

          {/* PANEL DE FORMULARIO SEGÚN PESTAÑA */}
          <div className={styles.formPanel}>
            {activeTab === 'products' && (
              <form onSubmit={handleCreateOrUpdateProduct}>
                <h2 className={styles.formTitle}>
                  {isEditing
                    ? `Editando Producto: ${productForm.name}`
                    : 'Registrar Nuevo Producto'}
                </h2>

                <div className={styles.gridForm}>
                  <div>
                    <label className={styles.label}>Nombre del Producto</label>
                    <input
                      className={styles.inputField}
                      placeholder="Ej. Proteína ISO 100 Dymatize"
                      value={productForm.name}
                      onChange={(e) =>
                        setProductForm({ ...productForm, name: e.target.value })
                      }
                      required
                    />
                  </div>

                  <div>
                    <label className={styles.label}>Precio Base (CLP)</label>
                    <input
                      className={styles.inputField}
                      type="text"
                      inputMode="numeric"
                      placeholder="Ej. 109990"
                      value={productForm.price}
                      onChange={(e) => {
                        if (/^\d*$/.test(e.target.value)) {
                          setProductForm({
                            ...productForm,
                            price: e.target.value,
                          });
                        }
                      }}
                      required
                    />
                  </div>

                  <div>
                    <label className={styles.label}>
                      <FiPercent
                        style={{ marginRight: 4, verticalAlign: 'middle' }}
                      />
                      Descuento Individual (%)
                    </label>
                    <input
                      className={styles.inputField}
                      type="number"
                      min={0}
                      max={90}
                      placeholder="0"
                      value={productForm.discount}
                      onChange={(e) =>
                        setProductForm({
                          ...productForm,
                          discount: e.target.value,
                        })
                      }
                    />
                    {Number(productForm.price) > 0 &&
                      Number(productForm.discount) > 0 && (
                        <span className={styles.discountPreviewHint}>
                          Precio final con {productForm.discount}% OFF:{' '}
                          <strong>
                            {formatPriceCLP(
                              Math.round(
                                Number(productForm.price) *
                                  (1 - Number(productForm.discount) / 100),
                              ),
                            )}
                          </strong>
                        </span>
                      )}
                  </div>

                  <div>
                    <label className={styles.label}>Stock Disponible</label>
                    <input
                      className={styles.inputField}
                      type="number"
                      min={0}
                      placeholder="0"
                      value={productForm.stock}
                      onChange={(e) =>
                        setProductForm({
                          ...productForm,
                          stock: e.target.value,
                        })
                      }
                      required
                    />
                  </div>

                  <div className={styles.fullWidth}>
                    <label className={styles.label}>Catálogo</label>
                    <FancySelect
                      size="md"
                      value={productForm.catalogId}
                      onChange={(v) => setProductForm({
                          ...productForm,
                          catalogId: v,
                        })}
                      required
                      placeholder="Seleccionar Categoría"
                      options={catalogsList.map((cat: any) => ({
                        value: String(cat.id),
                        label: cat.name,
                        text: cat.name,
                      }))}
                    />
                  </div>

                  <div className={styles.fullWidth}>
                    <label className={styles.label}>
                      <FiTag
                        style={{ marginRight: 6, verticalAlign: 'middle' }}
                      />
                      Tags / Categorías de Filtrado
                    </label>
                    <div className={styles.tagsSelectorGrid}>
                      {PREDEFINED_TAGS.map((tag) => {
                        const isSelected = productForm.tags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => toggleTag(tag)}
                            className={`${styles.tagChipBtn} ${
                              isSelected ? styles.tagChipActive : ''
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>

                    <div className={styles.customTagRow}>
                      <input
                        type="text"
                        className={styles.inputField}
                        placeholder="Añadir otro tag personalizado..."
                        value={customTagInput}
                        onChange={(e) => setCustomTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomTag();
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomTag}
                        className={styles.addTagBtn}
                      >
                        <FiPlus /> Añadir Tag
                      </button>
                    </div>
                  </div>

                  <div className={styles.fullWidth}>
                    <label className={styles.label}>Descripción</label>
                    <textarea
                      className={styles.textareaField}
                      placeholder="Describe beneficios, servicios, formato y modo de uso..."
                      value={productForm.description}
                      onChange={(e) =>
                        setProductForm({
                          ...productForm,
                          description: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className={`${styles.fileUpload} ${styles.fullWidth}`}>
                    <label
                      className={styles.label}
                      style={{ cursor: 'pointer' }}
                    >
                      {isEditing
                        ? 'Cambiar Imagen del Producto (Opcional)'
                        : 'Imagen del Producto'}
                      <input
                        type="file"
                        ref={fileInputRef}
                        accept="image/*"
                        style={{ display: 'block', marginTop: '10px' }}
                      />
                    </label>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px' }}>
                  {isEditing && (
                    <button
                      type="button"
                      onClick={resetProductForm}
                      className={styles.cancelBtn}
                    >
                      Cancelar Edición
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={loading}
                    className={styles.submitBtn}
                  >
                    {loading
                      ? 'Guardando...'
                      : isEditing
                      ? 'Guardar Cambios del Producto'
                      : 'Crear Producto'}
                  </button>
                </div>
              </form>
            )}

            {activeTab === 'event' && (
              <form onSubmit={handleSaveDiscountEvent}>
                <div className={styles.eventFormHeader}>
                  <div>
                    <h2 className={styles.formTitle} style={{ marginBottom: 4, border: 'none' }}>
                      Programar Evento Temporal de Descuento Masivo
                    </h2>
                    <p style={{ margin: 0, color: 'var(--fg-text-muted)', fontSize: '0.86rem' }}>
                      Selecciona el nombre del evento, el porcentaje de descuento, el rango de fecha/hora y marca los productos participantes.
                    </p>
                  </div>
                  {activeEventData?.active && (
                    <button
                      type="button"
                      onClick={handleStopDiscountEvent}
                      className={styles.stopEventBtn}
                    >
                      Finalizar Evento Activo
                    </button>
                  )}
                </div>

                <div className={styles.gridForm}>
                  <div>
                    <label className={styles.label}>
                      Nombre del Evento (Spinner)
                    </label>
                    <FancySelect
                      size="md"
                      value={eventForm.eventName}
                      onChange={(v) => setEventForm({
                          ...eventForm,
                          eventName: v,
                        })}
                      options={[
                        ...EVENT_NAMES.map((ev) => ({ value: String(ev), label: <>{ev}</> })),
                      ]}
                    />
                  </div>

                  <div>
                    <label className={styles.label}>
                      Porcentaje de Descuento Masivo (%)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={85}
                      className={styles.inputField}
                      value={eventForm.discountPercent}
                      onChange={(e) =>
                        setEventForm({
                          ...eventForm,
                          discountPercent: Number(e.target.value),
                        })
                      }
                      required
                    />
                  </div>

                  <div>
                    <label className={styles.label}>
                      <FiCalendar style={{ marginRight: 5 }} />
                      Fecha y Hora de Inicio
                    </label>
                    <input
                      type="datetime-local"
                      className={styles.inputField}
                      value={eventForm.startTime}
                      onChange={(e) =>
                        setEventForm({
                          ...eventForm,
                          startTime: e.target.value,
                        })
                      }
                      required
                    />
                  </div>

                  <div>
                    <label className={styles.label}>
                      <FiCalendar style={{ marginRight: 5 }} />
                      Fecha y Hora de Término
                    </label>
                    <input
                      type="datetime-local"
                      className={styles.inputField}
                      value={eventForm.endTime}
                      onChange={(e) =>
                        setEventForm({
                          ...eventForm,
                          endTime: e.target.value,
                        })
                      }
                      required
                    />
                  </div>

                  <div className={styles.fullWidth}>
                    <div className={styles.eventProductsHeader}>
                      <label className={styles.label} style={{ margin: 0 }}>
                        Selecciona los Productos incluidos en el Evento (
                        {eventForm.productIds.length} seleccionados)
                      </label>
                      <button
                        type="button"
                        onClick={selectAllProductsForEvent}
                        className={styles.selectAllBtn}
                      >
                        <FiCheckSquare size={14} />{' '}
                        {eventForm.productIds.length === productsList.length
                          ? 'Desmarcar Todos'
                          : 'Seleccionar Todos'}
                      </button>
                    </div>

                    <div className={styles.eventProductsSelectorGrid}>
                      {productsList.map((p) => {
                        const checked = eventForm.productIds.includes(p.id);
                        return (
                          <div
                            key={p.id}
                            onClick={() => toggleProductInEvent(p.id)}
                            className={`${styles.eventProductCheckCard} ${
                              checked ? styles.eventProductCheckActive : ''
                            }`}
                          >
                            <img src={p.imageUrl} alt={p.name} />
                            <div className={styles.eventProductCheckInfo}>
                              <strong>{p.name}</strong>
                              <span>
                                Normal: {formatPriceCLP(p.originalPrice || p.price)} →{' '}
                                <em style={{ color: 'var(--fgt-text-34d399)', fontStyle: 'normal', fontWeight: 700 }}>
                                  {formatPriceCLP(
                                    Math.round(
                                      Number(p.originalPrice || p.price) *
                                        (1 - eventForm.discountPercent / 100),
                                    ),
                                  )}
                                </em>
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className={styles.submitBtn}
                >
                  {loading
                    ? 'Activando Evento...'
                    : `Activar Evento "${eventForm.eventName}" (${eventForm.discountPercent}% OFF)`}
                </button>
              </form>
            )}

            {activeTab === 'catalogs' && (
              <form onSubmit={handleCreateCatalog}>
                <h2 className={styles.formTitle}>Crear Nuevo Catálogo</h2>
                <div className={styles.gridForm}>
                  <div className={styles.fullWidth}>
                    <label className={styles.label}>Nombre del Catálogo</label>
                    <input
                      className={styles.inputField}
                      value={catalogForm.name}
                      onChange={(e) =>
                        setCatalogForm({ ...catalogForm, name: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div className={styles.fullWidth}>
                    <label className={styles.label}>Descripción</label>
                    <textarea
                      className={styles.textareaField}
                      value={catalogForm.description}
                      onChange={(e) =>
                        setCatalogForm({
                          ...catalogForm,
                          description: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className={styles.submitBtn}
                >
                  Crear Catálogo
                </button>
              </form>
            )}
          </div>

          {/* =================================================================
              ADMINISTRADOR DE INVENTARIO CON BUSCADOR Y FILTROS ESTILO USUARIO (SIN SLIDER DE PRECIOS)
             ================================================================= */}
          <section className={styles.tableContainer}>
            <div className={styles.inventoryHeaderRow}>
              <div>
                <h2 className={styles.formTitle} style={{ margin: 0, border: 'none', padding: 0 }}>
                  Inventario Actual ({filteredInventory.length})
                </h2>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.84rem', color: 'var(--fg-text-muted)' }}>
                  Filtra por categoría o busca por nombre y administra descuentos o stock al instante.
                </p>
              </div>
            </div>

            {/* BARRA DE BÚSQUEDA + PÍLDORAS DE CATEGORÍAS (SIN SLIDER DE PRECIOS) */}
            <div className={styles.inventoryFiltersBox}>
              <div className={styles.adminSearchBox}>
                <FiSearch className={styles.adminSearchIcon} />
                <input
                  type="text"
                  placeholder="Buscar proteínas, creatinas, straps, combos..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={styles.adminSearchInput}
                />
                {searchQuery && (
                  <button
                    type="button"
                    className={styles.clearSearchBtn}
                    onClick={() => setSearchQuery('')}
                  >
                    <FiX />
                  </button>
                )}
              </div>

              <div className={styles.categoryPillsBar}>
                <button
                  type="button"
                  onClick={() => setSelectedCategory('Todos')}
                  className={`${styles.categoryPill} ${
                    selectedCategory === 'Todos'
                      ? styles.categoryPillActive
                      : ''
                  }`}
                >
                  Todos
                </button>
                {PREDEFINED_TAGS.map((cat) => {
                  const isSpecial = cat === 'Combos' || cat === 'Promos';
                  const isActive = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`${styles.categoryPill} ${
                        isSpecial ? styles.specialPromoPill : ''
                      } ${isActive ? styles.categoryPillActive : ''}`}
                    >
                      {isSpecial && <FiZap size={13} />}
                      {cat}
                      {isSpecial && <span className={styles.hotDot}>HOT</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Imagen</th>
                  <th>Nombre</th>
                  <th>Tags / Categorías</th>
                  <th>Precio Normal</th>
                  <th>Descuento / Precio Final</th>
                  <th>Stock</th>
                  <th style={{ textAlign: 'center' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredInventory.map((prod) => {
                  const hasDiscount = Number(prod.effectiveDiscount || 0) > 0;
                  return (
                    <tr key={prod.id}>
                      <td>
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          style={{
                            width: '46px',
                            height: '46px',
                            objectFit: 'cover',
                            borderRadius: '8px',
                            background: 'var(--fgt-bg-ffffff)',
                          }}
                        />
                      </td>
                      <td style={{ fontWeight: 700 }}>{prod.name}</td>
                      <td>
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: '4px',
                          }}
                        >
                          {Array.isArray(prod.tags) && prod.tags.length > 0 ? (
                            prod.tags.map((t: string) => (
                              <span key={t} className={styles.tableTagPill}>
                                {t}
                              </span>
                            ))
                          ) : (
                            <small style={{ color: 'var(--fg-text-dim)' }}>Sin tags</small>
                          )}
                        </div>
                      </td>
                      <td
                        style={{
                          textDecoration: hasDiscount ? 'line-through' : 'none',
                          color: hasDiscount ? 'var(--fg-text-dim)' : 'var(--fg-text)',
                        }}
                      >
                        {formatPriceCLP(prod.originalPrice || prod.price)}
                      </td>
                      <td>
                        {hasDiscount ? (
                          <div className={styles.discountCellGroup}>
                            <strong style={{ color: 'var(--fgt-text-34d399)' }}>
                              {formatPriceCLP(prod.finalPrice)}
                            </strong>
                            <span className={styles.discountBadgeTable}>
                              -{prod.effectiveDiscount}% OFF{' '}
                              {prod.eventName ? `(${prod.eventName})` : ''}
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--fg-text-dim)', fontSize: '0.8rem' }}>
                            Sin descuento
                          </span>
                        )}
                      </td>
                      <td
                        style={{
                          color: prod.stock < 5 ? 'var(--fgt-text-f87171)' : 'var(--fgt-text-34d399)',
                          fontWeight: 700,
                        }}
                      >
                        {prod.stock}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div
                          style={{
                            display: 'inline-flex',
                            gap: '8px',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => startEditing(prod)}
                            className={styles.tableEditBtn}
                          >
                            <FiEdit2 size={13} /> Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmationId(prod.id)}
                            className={styles.tableDeleteBtn}
                          >
                            <FiTrash2 size={13} /> Eliminar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredInventory.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      style={{
                        textAlign: 'center',
                        padding: '32px',
                        color: 'var(--fg-text-dim)',
                      }}
                    >
                      No se encontraron productos con estos criterios.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>

          {deleteConfirmationId && (
            <div className={styles.confirmOverlay}>
              <div className={styles.confirmCard}>
                <h3 style={{ marginTop: 0, color: 'var(--fg-text)' }}>
                  ¿Eliminar producto?
                </h3>
                <p style={{ color: 'var(--fg-text-muted)', marginBottom: '1.5rem' }}>
                  Esta acción eliminará el producto permanentemente de la
                  colección products.
                </p>
                <div
                  style={{
                    display: 'flex',
                    gap: '10px',
                    justifyContent: 'center',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmationId(null)}
                    className={styles.confirmCancelBtn}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={confirmDelete}
                    className={styles.confirmDangerBtn}
                  >
                    Sí, Eliminar
                  </button>
                </div>
              </div>
            </div>
          )}

          {toast.show && (
            <Toast
              message={toast.message}
              type={toast.type}
              onClose={() => setToast({ ...toast, show: false })}
            />
          )}
        </main>
      </div>
    </div>
  );
}