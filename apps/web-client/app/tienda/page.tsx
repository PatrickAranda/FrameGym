'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { auth } from '../../lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import Toast from '../components/toast/Toast';
import FrameBotChat from '../components/FrameBotChat';
import styles from './Tienda.module.css';
import Bone, { times } from '../components/skeleton/Bone';
import {
  FiShoppingCart,
  FiHeart,
  FiTrash2,
  FiCreditCard,
  FiX,
  FiCheckCircle,
  FiMapPin,
  FiUser,
  FiMail,
  FiPhone,
  FiPackage,
  FiTruck,
  FiSearch,
  FiSliders,
  FiStar,
  FiZap,
  FiMessageSquare,
  FiShield,
  FiClock,
  FiRefreshCw,
  FiArrowRight,
  FiExternalLink,
  FiCopy,
  FiShoppingBag,
  FiMaximize2,
  FiCalendar,
} from 'react-icons/fi';
import { regiones } from '../data/chile-data';
import { apiFetch } from '@/lib/api-fetch';

const BACKEND_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
const API_URL = `${BACKEND_BASE}/tienda`;
const SUCURSALES_URL = `${BACKEND_BASE}/sucursales`;

const MARQUEE_CATEGORIES = [
  'Combos',
  'Promos',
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
];

interface Sucursal {
  id: string;
  Nombre: string;
  Comuna: string;
  Dirección: string;
  Puntuación: string;
}

interface CompletedOrderInfo {
  orderId: string;
  folio: string;
  siiTrackId?: string;
  montoNeto?: number;
  montoIva?: number;
  deliveryMethod: 'pickup' | 'delivery';
  pickupCode?: string;
  pickupQrDataUrl?: string;
  pickupBranch?: Sucursal;
  email: string;
  buyOrder?: string;
  authorizationCode?: string;
  paymentType?: string;
  cardLast4?: string;
  amount?: number;
}

export default function StorePage() {
  const router = useRouter();
  const [user, setUser]: any = useState(null);
  const [userProfileName, setUserProfileName] = useState('Atleta FrameGym');

  const [products, setProducts] = useState([] as any[]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [discountEvent, setDiscountEvent]: any = useState(null);
  const [cart, setCart] = useState([] as any[]);
  const [favorites, setFavorites] = useState(() => new Set<string>());
  const [sucursales, setSucursales] = useState([] as Sucursal[]);
  const [recommendedBranchId, setRecommendedBranchId] = useState('');
  const [selectedBranchId, setSelectedBranchId] = useState('');

  // Estados de "Mis Pedidos" del Usuario (Separados en Despacho BlueExpress y Punto de Retiro)
  const [myOrders, setMyOrders] = useState([] as any[]);
  const [isOrdersModalOpen, setIsOrdersModalOpen] = useState(false);
  const [ordersTab, setOrdersTab] = useState(
    'delivery' as 'delivery' | 'pickup',
  );
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [qrPreviewOrder, setQrPreviewOrder]: any = useState(null);

  const [selectedCategory, setSelectedCategory] = useState('Todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [maxPriceLimit, setMaxPriceLimit] = useState(300000);
  const [selectedMaxPrice, setSelectedMaxPrice] = useState(300000);

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState(1 as 1 | 2);
  const [deliveryMethod, setDeliveryMethod] = useState(
    'pickup' as 'pickup' | 'delivery',
  );
  const [loadingPay, setLoadingPay] = useState(false);
  const [verifyingWebpay, setVerifyingWebpay] = useState(false);
  const [viewFavorites, setViewFavorites] = useState(false);

  const [productToView, setProductToView]: any = useState(null);
  const [modalQty, setModalQty] = useState(1);
  const [productReviews, setProductReviews] = useState([] as any[]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [myRating, setMyRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [myComment, setMyComment] = useState('');
  const [hasExistingReview, setHasExistingReview] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);

  const [completedOrder, setCompletedOrder] = useState(
    null as CompletedOrderInfo | null,
  );

  const processedTokenRef = useRef(null as string | null);

  const [toast, setToast] = useState({
    show: false,
    message: '',
    type: 'success' as 'success' | 'error',
  });

  const [shippingForm, setShippingForm] = useState({
    rut: '',
    fullName: '',
    email: '',
    phone: '',
    region: '',
    comuna: '',
    address: '',
  });

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ show: true, message, type });
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        router.push('/login');
      } else {
        setUser(currentUser);
        setShippingForm((prev) => ({
          ...prev,
          email: currentUser.email || '',
        }));
        fetchProducts();
        fetchActiveEvent();
        fetchCart(currentUser.uid);
        fetchFavorites(currentUser.uid);
        fetchSavedContact(currentUser.uid);
        fetchMyOrders();
        await fetchBranchesAndRecommend(currentUser);
      }
    });
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  // Confirmar automáticamente la compra en Tienda al regresar desde Transbank Webpay Plus (?token_ws=...)
  useEffect(() => {
    if (!user || typeof window === 'undefined') return;

    const params = new URLSearchParams(window.location.search);
    const tokenWs = params.get('token_ws');
    const tbkToken = params.get('TBK_TOKEN');

    if (tbkToken && !tokenWs) {
      window.history.replaceState({}, '', window.location.pathname);
      showToast(
        'La compra en Webpay Plus fue anulada antes de completarse.',
        'error',
      );
      return;
    }

    if (tokenWs && processedTokenRef.current !== tokenWs) {
      processedTokenRef.current = tokenWs;
      window.history.replaceState({}, '', window.location.pathname);
      confirmarCompraWebpay(tokenWs, user);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const confirmarCompraWebpay = async (tokenWs: string, currentUser: any) => {
    setVerifyingWebpay(true);
    try {
      const res = await apiFetch(`${BACKEND_BASE}/transbank/commit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token_ws: tokenWs }),
      });

      const result = await res.json().catch(() => null);

      if (res.ok && result?.success) {
        setCompletedOrder({
          orderId: result.orderId,
          folio: result.folio,
          siiTrackId: result.siiTrackId,
          montoNeto: result.montoNeto,
          montoIva: result.montoIva,
          deliveryMethod: result.deliveryMethod || 'pickup',
          pickupCode: result.pickupCode,
          pickupQrDataUrl: result.pickupQrDataUrl,
          pickupBranch: result.pickupBranch,
          email: result.email || currentUser.email || '',
          buyOrder: result.buyOrder,
          authorizationCode: result.authorizationCode,
          paymentType: result.paymentType,
          cardLast4: result.cardLast4,
          amount: result.amount,
        });

        showToast(
          result.message ||
            '¡Compra aprobada por Webpay Plus! Boleta SII y Voucher enviados a tu correo.',
          'success',
        );
        setCart([]);
        setIsCheckoutOpen(false);
        setCheckoutStep(1);
        fetchProducts();
        fetchMyOrders(true);
      } else {
        showToast(
          result?.message ||
            'El pago fue rechazado por Transbank Webpay Plus.',
          'error',
        );
      }
    } catch (error) {
      console.error('Error confirmando compra Webpay:', error);
      showToast(
        'Error al verificar la transacción con Transbank Webpay.',
        'error',
      );
    } finally {
      setVerifyingWebpay(false);
    }
  };

  useEffect(() => {
    if (!isOrdersModalOpen || !user) return;
    const interval = setInterval(() => {
      if (!document.hidden) fetchMyOrders(true);
    }, 30000);
    return () => clearInterval(interval);
  }, [isOrdersModalOpen, user]);

  const fetchActiveEvent = async () => {
    try {
      const res = await apiFetch(`${API_URL}/discount-event`);
      if (res.ok) {
        const data = await res.json();
        if (data?.isCurrentlyActive) {
          setDiscountEvent(data);
        } else {
          setDiscountEvent(null);
        }
      }
    } catch {
      setDiscountEvent(null);
    }
  };

  const fetchMyOrders = async (silent = false) => {
    if (!silent) setLoadingOrders(true);
    try {
      const res = await apiFetch(`${API_URL}/orders/mine`);
      if (res.ok) {
        const orders = await res.json();
        if (Array.isArray(orders)) setMyOrders(orders);
      }
    } catch (error) {
      console.error('Error cargando pedidos del usuario:', error);
    } finally {
      if (!silent) setLoadingOrders(false);
    }
  };

  const fetchSavedContact = async (uid: string) => {
    const localContact = localStorage.getItem(`framegym_contact_${uid}`);
    if (localContact) {
      try {
        const parsedContact = JSON.parse(localContact);
        setShippingForm((prev) => ({
          ...prev,
          rut: parsedContact.rut || prev.rut,
          phone: parsedContact.phone || prev.phone,
          fullName: parsedContact.fullName || prev.fullName,
          region: parsedContact.region || prev.region,
          comuna: parsedContact.comuna || prev.comuna,
          address: parsedContact.address || prev.address,
        }));
      } catch {}
    }

    try {
      const res = await apiFetch(`${API_URL}/payment-method/${uid}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.savedContact) {
          setShippingForm((prev) => {
            const updated = {
              ...prev,
              rut: data.savedContact.rut || prev.rut,
              phone: data.savedContact.phone || prev.phone,
              fullName: data.savedContact.fullName || prev.fullName,
              region: data.savedContact.region || prev.region,
              comuna: data.savedContact.comuna || prev.comuna,
              address: data.savedContact.address || prev.address,
            };
            localStorage.setItem(
              `framegym_contact_${uid}`,
              JSON.stringify(updated),
            );
            return updated;
          });
        }
      }
    } catch (error) {
      console.error('Error cargando contacto guardado:', error);
    }
  };

  const fetchBranchesAndRecommend = async (currentUser: any) => {
    try {
      const res = await apiFetch(SUCURSALES_URL);
      if (!res.ok) return;
      const data: Sucursal[] = await res.json();

      let preferredId = localStorage.getItem('framegym_selected_branch') || '';

      try {
        const token = await currentUser.getIdToken();
        const profRes = await apiFetch(`${BACKEND_BASE}/auth/profile`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (profRes.ok) {
          const prof = await profRes.json();
          const fullName =
            `${prof.nombre || ''} ${prof.apellido || ''}`.trim();
          if (fullName) {
            setUserProfileName(fullName);
          } else {
            setUserProfileName(
              currentUser.email?.split('@')[0] || 'Atleta FrameGym',
            );
          }

          setShippingForm((prev) => ({
            ...prev,
            fullName: fullName || prev.fullName,
            rut: prev.rut || prof.rut || prof.savedContact?.rut || '',
            phone:
              prev.phone ||
              prof.telefono ||
              prof.phone ||
              prof.savedContact?.phone ||
              '',
          }));

          if (!preferredId && data.length > 0) {
            const match = data.find(
              (b) =>
                b.id === prof.sucursalId ||
                (prof.comuna &&
                  b.Comuna?.toLowerCase() === prof.comuna.toLowerCase()),
            );
            if (match) preferredId = match.id;
          }
        }
      } catch (err) {
        console.error(err);
      }

      if (data.length === 0) return;

      if (!preferredId || !data.some((b) => b.id === preferredId)) {
        preferredId = data[0].id;
      }

      const sorted = [...data].sort((a, b) =>
        a.id === preferredId ? -1 : b.id === preferredId ? 1 : 0,
      );

      setSucursales(sorted);
      setRecommendedBranchId(preferredId);
      setSelectedBranchId(preferredId);
    } catch (error) {
      console.error('Error cargando sucursales:', error);
    }
  };

  const fetchProducts = async () => {
    try {
    const res = await apiFetch(`${API_URL}/products`);
    if (res.ok) {
      const data = await res.json();
      setProducts(data);
      if (data.length > 0) {
        const highest = Math.max(
          ...data.map((p: any) => Number(p.finalPrice ?? p.price ?? 0)),
          50000,
        );
        const roundedMax = Math.ceil(highest / 10000) * 10000;
        setMaxPriceLimit(roundedMax);
        setSelectedMaxPrice(roundedMax);
      }
    }
    } catch (err) {
      console.error('Error cargando productos:', err);
    } finally {
      setProductsLoading(false);
    }
  };

  const fetchCart = async (uid: string) => {
    const res = await apiFetch(`${API_URL}/cart/${uid}`);
    if (res.ok) setCart(await res.json());
  };

  const fetchFavorites = async (uid: string) => {
    const res = await apiFetch(`${API_URL}/favorites/${uid}`);
    if (res.ok) {
      const data = await res.json();
      setFavorites(new Set(data.map((f: any) => String(f.productId))));
    }
  };

  const getEffectiveProductPricing = (prod: any) => {
    const basePrice = Number(prod.originalPrice ?? prod.price ?? 0);
    const individualDiscount = Number(prod.discount ?? 0);
    let eventDiscount = 0;
    let activeEventLabel: string | null = prod.eventName || null;

    if (
      discountEvent &&
      discountEvent.isCurrentlyActive &&
      Array.isArray(discountEvent.productIds) &&
      discountEvent.productIds.includes(prod.id)
    ) {
      eventDiscount = Number(discountEvent.discountPercent || 0);
      activeEventLabel = discountEvent.eventName;
    }

    const effectiveDiscount = Math.max(
      Number(prod.effectiveDiscount ?? 0),
      individualDiscount,
      eventDiscount,
    );
    const finalPrice =
      effectiveDiscount > 0
        ? Math.round(basePrice * (1 - effectiveDiscount / 100))
        : basePrice;

    return {
      basePrice,
      effectiveDiscount,
      finalPrice,
      eventLabel: effectiveDiscount > 0 ? activeEventLabel : null,
    };
  };

  const openProductModal = async (prod: any) => {
    setProductToView(prod);
    setModalQty(1);
    setMyRating(5);
    setHoverRating(0);
    setMyComment('');
    setHasExistingReview(false);
    setLoadingReviews(true);

    try {
      const res = await apiFetch(`${API_URL}/product/${prod.id}/reviews`);
      if (res.ok) {
        const revs = await res.json();
        setProductReviews(revs);
        if (user) {
          const mine = revs.find(
            (r: any) => r.userId === user.uid || r.id === user.uid,
          );
          if (mine) {
            setHasExistingReview(true);
            setMyRating(Number(mine.rating || 5));
            setMyComment(mine.comment || '');
          }
        }
      } else {
        setProductReviews([]);
      }
    } catch {
      setProductReviews([]);
    } finally {
      setLoadingReviews(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !productToView) return;
    if (!myComment.trim()) {
      showToast('Escribe un comentario para tu reseña', 'error');
      return;
    }

    setSubmittingReview(true);
    try {
      const res = await apiFetch(
        `${API_URL}/product/${productToView.id}/reviews`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: user.uid,
            userName: userProfileName,
            userEmail: user.email,
            rating: myRating,
            comment: myComment,
          }),
        },
      );

      if (!res.ok) throw new Error('Error al guardar reseña');
      const result = await res.json();

      setHasExistingReview(true);

      const updatedProd = {
        ...productToView,
        ratingAvg: result.ratingAvg,
        ratingCount: result.ratingCount,
      };
      setProductToView(updatedProd);
      setProducts((prev) =>
        prev.map((p) => (p.id === updatedProd.id ? updatedProd : p)),
      );

      const revRes = await apiFetch(
        `${API_URL}/product/${productToView.id}/reviews`,
      );
      if (revRes.ok) setProductReviews(await revRes.json());

      showToast(
        result.isUpdate
          ? '¡Tu reseña fue actualizada!'
          : '¡Gracias por calificar este producto!',
        'success',
      );
    } catch (err: any) {
      showToast(err.message || 'No se pudo publicar la reseña', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  // ---------------------------------------------------------------
  // ANIMACIÓN "VUELO AL CARRITO": clona la imagen del producto y la
  // lleva en curva hasta el botón flotante del carrito.
  // ---------------------------------------------------------------
  const cartBtnRef = useRef(null as HTMLButtonElement | null);
  const detailImgRef = useRef(null as HTMLImageElement | null);
  const [cartBumpKey, setCartBumpKey] = useState(0);

  const bumpCart = () => setCartBumpKey((k) => k + 1);

  const flyToCart = (sourceImg: HTMLImageElement | null | undefined) => {
    if (typeof window === 'undefined') return;
    const target = cartBtnRef.current;
    const reduceMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    if (!sourceImg || !target || reduceMotion) {
      bumpCart();
      return;
    }

    const from = sourceImg.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    const size = Math.min(from.width, from.height, 220);
    const startX = from.left + from.width / 2 - size / 2;
    const startY = from.top + from.height / 2 - size / 2;
    const dx = to.left + to.width / 2 - (startX + size / 2);
    const dy = to.top + to.height / 2 - (startY + size / 2);

    const ghost = document.createElement('div');
    ghost.className = styles.flyGhost;
    ghost.style.left = `${startX}px`;
    ghost.style.top = `${startY}px`;
    ghost.style.width = `${size}px`;
    ghost.style.height = `${size}px`;
    const img = document.createElement('img');
    img.src = sourceImg.currentSrc || sourceImg.src;
    img.alt = '';
    ghost.appendChild(img);
    document.body.appendChild(ghost);

    const anim = ghost.animate(
      [
        { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1, borderRadius: '18px' },
        { transform: `translate(${dx * 0.08}px, ${dy * 0.08 - 30}px) scale(0.82) rotate(-6deg)`, opacity: 1, borderRadius: '24px', offset: 0.18 },
        { transform: `translate(${dx * 0.55}px, ${dy * 0.35 - 90}px) scale(0.42) rotate(10deg)`, opacity: 0.95, borderRadius: '50%', offset: 0.6 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.08) rotate(25deg)`, opacity: 0.2, borderRadius: '50%' },
      ],
      { duration: 850, easing: 'cubic-bezier(0.55, 0, 0.35, 1)', fill: 'forwards' },
    );
    anim.onfinish = () => {
      ghost.remove();
      bumpCart();
    };
    anim.oncancel = () => ghost.remove();
  };

  const addToCart = async (product: any, customQty: number = 1) => {
    if (!user) return;
    const prodId = product.id || product.productId;
    const pricing = getEffectiveProductPricing(product);
    const existing = cart.find((c) => c.productId === prodId);
    const newQty = existing
      ? Number(existing.quantity || 1) + customQty
      : customQty;

    const itemPayload = {
      productId: prodId,
      name: product.name,
      price: pricing.finalPrice,
      image: product.image || product.imageUrl,
      quantity: newQty,
    };

    setCart((prev) => {
      const idx = prev.findIndex((c) => c.productId === prodId);
      if (idx > -1) {
        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          price: pricing.finalPrice,
          quantity: newQty,
        };
        return copy;
      }
      return [...prev, itemPayload];
    });

    showToast(`Se añadieron ${customQty} un. al carrito`, 'success');

    try {
      await apiFetch(`${API_URL}/cart/${user.uid}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(itemPayload),
      });
      fetchCart(user.uid);
    } catch {
      fetchCart(user.uid);
    }
  };

  const updateQuantity = async (productId: string, newQty: number) => {
    if (newQty < 1) return;
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId ? { ...item, quantity: newQty } : item,
      ),
    );
    try {
      const target = cart.find((i) => i.productId === productId);
      if (target) {
        await apiFetch(`${API_URL}/cart/${user.uid}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...target, quantity: newQty }),
        });
      }
    } catch {}
  };

  const removeFromCart = async (productId: string) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
    await apiFetch(`${API_URL}/cart/${user.uid}/${productId}`, {
      method: 'DELETE',
    });
    showToast('Producto eliminado del carrito', 'success');
  };

  const toggleFavorite = async (productId: string) => {
    const newFavs = new Set(favorites);
    if (newFavs.has(productId)) newFavs.delete(productId);
    else newFavs.add(productId);
    setFavorites(newFavs);
    try {
      await apiFetch(`${API_URL}/favorite/${user.uid}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId }),
      });
    } catch {
      fetchFavorites(user.uid);
    }
  };

  const handleCopyTestCard = (cardStr: string, label: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(cardStr);
      showToast(`${label} (${cardStr}) copiada al portapapeles`, 'success');
    }
  };

  // Iniciar pago en Transbank Webpay Plus REST
  const handleFinalPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setLoadingPay(true);

    try {
      const selectedBranchObj = sucursales.find(
        (b) => b.id === selectedBranchId,
      );

      localStorage.setItem(
        `framegym_contact_${user.uid}`,
        JSON.stringify(shippingForm),
      );

      const returnUrl = `${window.location.origin}/tienda`;
      const res = await apiFetch(`${BACKEND_BASE}/transbank/store/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.uid,
          email: shippingForm.email || user.email || '',
          deliveryMethod,
          shippingAddress: shippingForm,
          pickupBranch: deliveryMethod === 'pickup' ? selectedBranchObj : null,
          returnUrl,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url || !data?.token) {
        throw new Error(
          data?.message || 'No se pudo iniciar la sesión en Webpay Plus',
        );
      }

      // Redirigir mediante POST al formulario oficial de Transbank Webpay Plus
      const form = document.createElement('form');
      form.method = 'POST';
      form.action = data.url;

      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = 'token_ws';
      input.value = data.token;

      form.appendChild(input);
      document.body.appendChild(form);
      form.submit();
    } catch (error: any) {
      showToast('Error: ' + error.message, 'error');
      setLoadingPay(false);
    }
  };

  const normalizeText = (str: string) =>
    (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  const filteredProducts = useMemo(() => {
    return products.filter((prod) => {
      if (viewFavorites && !favorites.has(prod.id)) return false;

      const pricing = getEffectiveProductPricing(prod);
      if (pricing.finalPrice > selectedMaxPrice) return false;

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
        const isComboOrPack =
          (catNorm === 'combos' || catNorm === 'promos') &&
          (normalizeText(prod.name).includes('pack') ||
            normalizeText(prod.name).includes('+') ||
            pricing.effectiveDiscount > 0);
        if (!hasTag && !nameMatch && !isComboOrPack) return false;
      }

      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    products,
    discountEvent,
    viewFavorites,
    favorites,
    selectedMaxPrice,
    searchQuery,
    selectedCategory,
  ]);

  const deliveryOrders = useMemo(
    () => myOrders.filter((o) => o.deliveryMethod !== 'pickup'),
    [myOrders],
  );
  const pickupOrders = useMemo(
    () => myOrders.filter((o) => o.deliveryMethod === 'pickup'),
    [myOrders],
  );

  const sliderPercent =
    maxPriceLimit > 0
      ? Math.min(100, Math.round((selectedMaxPrice / maxPriceLimit) * 100))
      : 100;

  const totalCart = cart.reduce(
    (acc, item) => acc + Number(item.price) * Number(item.quantity),
    0,
  );
  const activePickupBranch = sucursales.find((b) => b.id === selectedBranchId);

  const formatOrderDate = (value?: string | number | Date | null) =>
    value
      ? new Date(value).toLocaleDateString('es-CL', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '';

  // Stepper animado de fases de un pedido. `current` es el índice de la
  // última fase alcanzada: las anteriores quedan "completadas" y la actual
  // late con un pulso para que el socio vea dónde va su pedido.
  const renderOrderTracker = (
    steps: {
      title: string;
      desc: string;
      icon: React.ReactNode;
      tone?: 'blue' | 'green';
    }[],
    current: number,
  ) => (
    <ol className={styles.shippingTrackerBox}>
      {steps.map((step, i) => {
        const state =
          i < current ? 'done' : i === current ? 'current' : 'pending';
        const toneClass =
          state !== 'pending' && step.tone === 'blue'
            ? styles.trackerStepBlueExpress
            : state !== 'pending' && step.tone === 'green'
            ? styles.trackerStepGreen
            : '';
        return (
          <React.Fragment key={step.title}>
            {i > 0 && (
              <li
                aria-hidden="true"
                className={`${styles.trackerConnector} ${
                  i <= current ? styles.trackerConnectorActive : ''
                } ${i === current ? styles.trackerConnectorFlowing : ''}`}
                style={{ '--tracker-delay': `${i * 260}ms` } as React.CSSProperties}
              />
            )}
            <li
              className={`${styles.trackerStep} ${
                state !== 'pending' ? styles.trackerStepDone : ''
              } ${state === 'current' ? styles.trackerStepCurrent : ''} ${toneClass}`}
              style={{ animationDelay: `${i * 260}ms` }}
              aria-current={state === 'current' ? 'step' : undefined}
            >
              <div className={styles.trackerDot}>
                {state === 'current' && (
                  <span className={styles.trackerPulse} aria-hidden="true" />
                )}
                {step.icon}
              </div>
              <div>
                <strong>
                  {i + 1}. {step.title}
                </strong>
                <small>{step.desc}</small>
              </div>
            </li>
          </React.Fragment>
        );
      })}
    </ol>
  );

  return (
    <div className={styles.pageContainer}>
      <Navbar onLogout={() => auth.signOut()} />

      {/* OVERLAY CUANDO SE ESTÁ VALIDANDO EL PAGO DE TRANSBANK WEBPAY */}
      {verifyingWebpay && (
        <div className={styles.modalOverlay}>
          <div className={styles.qrSuccessModal}>
            <FiRefreshCw
              size={42}
              color="var(--fg-gold-text)"
              style={{ marginBottom: 14 }}
            />
            <h2 className={styles.qrSuccessTitle}>
              CONFIRMANDO PAGO EN WEBPAY PLUS...
            </h2>
            <p className={styles.qrSuccessSubtitle}>
              Estamos validando tu transacción con Transbank y emitiendo tu
              Boleta Electrónica SII (DTE 39) + Voucher en PDF.
            </p>
          </div>
        </div>
      )}

      <section
        className={`${styles.categorySection} fg-enter-item`}
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '14px',
          paddingBottom: '15px',
        }}
      >
        <h2 className={styles.categoryTitle} style={{ marginBottom: 0 }}>
          {viewFavorites ? 'Mis Favoritos' : 'Catálogo Oficial'}
        </h2>

        <div className={styles.topHeaderActions} data-tour="tienda-acciones">
          <button
            type="button"
            className={styles.myOrdersHeaderBtn}
            onClick={() => {
              if (user) fetchMyOrders();
              setIsOrdersModalOpen(true);
            }}
          >
            <FiTruck size={17} />
            <span>Mis Pedidos</span>
            {myOrders.length > 0 && (
              <span className={styles.ordersCountPill}>{myOrders.length}</span>
            )}
          </button>

          <button
            type="button"
            className={styles.favListBtn}
            onClick={() => setViewFavorites(!viewFavorites)}
            style={
              viewFavorites
                ? {
                    background: '#EF4444',
                    color: 'white',
                    borderColor: '#EF4444',
                  }
                : {}
            }
          >
            <span style={{ display: 'flex', marginRight: 8 }}>
              <FiHeart
                {...({ fill: viewFavorites ? 'white' : 'none' } as any)}
              />
            </span>
            {viewFavorites ? 'Ver Todos' : 'Ver Favoritos'}
          </button>
        </div>
      </section>

      {/* --- BANNER ANUNCIO DE EVENTO TEMPORAL DE DESCUENTO MASIVO --- */}
      {discountEvent && discountEvent.isCurrentlyActive && (
        <section
          className={`${styles.eventAnnouncementBanner} fg-enter-item`}
          style={{ '--fg-enter-delay': '60ms' } as React.CSSProperties}
        >
          <div className={styles.eventBannerLeft}>
            <span className={styles.eventLiveTag}>
              <FiZap size={14} /> EVENTO TEMPORAL ACTIVO
            </span>
            <h3>
              {discountEvent.eventName} — ¡Hasta {discountEvent.discountPercent}
              % OFF en productos seleccionados!
            </h3>
            <p>
              Válido desde{' '}
              {new Date(discountEvent.startTime).toLocaleString('es-CL')} hasta{' '}
              {new Date(discountEvent.endTime).toLocaleString('es-CL')}
            </p>
          </div>
          <button
            type="button"
            className={styles.eventFilterBtn}
            onClick={() => setSelectedCategory('Promos')}
          >
            <span>VER OFERTAS DEL EVENTO</span>
            <span className={styles.eventArrowCircle}>
              <FiArrowRight size={16} strokeWidth={2.8} />
            </span>
          </button>
        </section>
      )}

      {/* --- FILTROS SUPERIORES + CINTA DE PRODUCCIÓN INFINITA --- */}
      <section
        className={`${styles.filtersContainer} fg-enter-item`}
        style={{ '--fg-enter-delay': '120ms' } as React.CSSProperties}
      >
        <div className={styles.filtersTopBar} data-tour="tienda-filtros">
          <div className={styles.searchBox}>
            <FiSearch className={styles.searchIcon} />
            <input
              type="text"
              placeholder="Buscar proteínas, creatinas, straps, combos..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={styles.searchInput}
            />
            {searchQuery && (
              <button
                className={styles.clearSearchBtn}
                onClick={() => setSearchQuery('')}
              >
                <FiX />
              </button>
            )}
          </div>

          <div className={styles.priceFilterBox}>
            <div className={styles.priceFilterHeader}>
              <span>
                <FiSliders
                  style={{ marginRight: 6, verticalAlign: 'middle' }}
                />
                Precio Máximo:
              </span>
              <strong className={styles.priceHighlight}>
                ${selectedMaxPrice.toLocaleString('es-CL')}
              </strong>
            </div>
            <input
              type="range"
              min={0}
              max={maxPriceLimit}
              step={1000}
              value={selectedMaxPrice}
              onChange={(e) => setSelectedMaxPrice(Number(e.target.value))}
              className={styles.priceRangeInput}
              style={{
                background: `linear-gradient(to right, #fbbf24 0%, #fbbf24 ${sliderPercent}%, rgba(255,255,255,0.12) ${sliderPercent}%, rgba(255,255,255,0.12) 100%)`,
              }}
            />
            <div className={styles.priceRangeLabels}>
              <span>$0</span>
              <span>
                ${Math.round(maxPriceLimit / 2).toLocaleString('es-CL')}
              </span>
              <span>${maxPriceLimit.toLocaleString('es-CL')}</span>
            </div>
          </div>
        </div>

        <div className={styles.conveyorWrapper}>
          <button
            type="button"
            onClick={() => setSelectedCategory('Todos')}
            className={`${styles.categoryPill} ${styles.staticAllPill} ${
              selectedCategory === 'Todos' ? styles.categoryPillActive : ''
            }`}
          >
            Todos
          </button>

          <div className={styles.conveyorViewport}>
            <div className={styles.conveyorBelt}>
              {[...MARQUEE_CATEGORIES, ...MARQUEE_CATEGORIES].map(
                (cat, idx) => {
                  const isSpecial = cat === 'Combos' || cat === 'Promos';
                  const isActive = selectedCategory === cat;
                  return (
                    <button
                      key={`${cat}-${idx}`}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`${styles.categoryPill} ${
                        isSpecial ? styles.specialPromoPill : ''
                      } ${isActive ? styles.categoryPillActive : ''}`}
                    >
                      {isSpecial && <FiZap className={styles.promoIcon} />}
                      {cat}
                      {isSpecial && <span className={styles.hotDot}>HOT</span>}
                    </button>
                  );
                },
              )}
            </div>
          </div>
        </div>
      </section>

      {/* --- GRID DE PRODUCTOS --- */}
      <section
        className={`${styles.categorySection} fg-enter-item`}
        style={{ paddingTop: '15px', '--fg-enter-delay': '180ms' } as React.CSSProperties}
      >
        <div className={styles.resultsCounter}>
          {productsLoading ? (
            <Bone w={150} h={12} />
          ) : (
            <>
          Mostrando <strong>{filteredProducts.length}</strong> productos
          {selectedCategory !== 'Todos' && (
            <>
              {' '}
              en{' '}
              <strong className={styles.activeCatText}>
                {selectedCategory}
              </strong>
              <button
                type="button"
                className={styles.resetCatInline}
                onClick={() => setSelectedCategory('Todos')}
              >
                (Quitar filtro ×)
              </button>
            </>
          )}
            </>
          )}
        </div>

        <div className={styles.grid} data-tour="tienda-productos">
          {/* SKELETON: mismas tarjetas que el catálogo real mientras llegan los productos */}
          {productsLoading &&
            times(8, (i) => (
              <div
                key={`sk-${i}`}
                className={`${styles.card} ${styles.cardSkeleton}`}
                aria-hidden="true"
              >
                <div className={styles.imgWrapper} style={{ background: 'transparent', padding: 0 }}>
                  <Bone w="100%" h="100%" r={14} />
                </div>
                <div className={styles.cardBody} style={{ alignItems: 'center' }}>
                  <Bone w="85%" h={16} />
                  <Bone w="55%" h={16} />
                  <Bone w={110} h={11} style={{ marginTop: 4 }} />
                  <Bone w={120} h={24} r={8} style={{ marginTop: 8 }} />
                  <Bone w="100%" h={40} r={999} style={{ marginTop: 'auto' }} />
                </div>
              </div>
            ))}

          {!productsLoading && filteredProducts.map((prod, prodIdx) => {
            const pricing = getEffectiveProductPricing(prod);
            const hasDiscount = pricing.effectiveDiscount > 0;

            return (
              <div
                key={prod.id}
                data-product-card
                className={`${styles.card} ${styles.cardEnter}`}
                style={{ animationDelay: `${Math.min(prodIdx, 12) * 55}ms` }}
              >
                <div
                  className={styles.imgWrapper}
                  onClick={() => openProductModal(prod)}
                  title="Haz clic para ver detalles y reseñas"
                >
                  {hasDiscount && (
                    <span className={styles.cornerDiscountBadge}>
                      -{pricing.effectiveDiscount}% OFF
                    </span>
                  )}
                  <img
                    src={prod.imageUrl || '/placeholder.png'}
                    alt={prod.name}
                  />
                  <button
                    className={`${styles.favBtn} ${
                      favorites.has(prod.id) ? styles.activeFav : ''
                    }`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(prod.id);
                    }}
                  >
                    <FiHeart />
                  </button>
                </div>

                <div className={styles.cardBody}>
                  {Array.isArray(prod.tags) && prod.tags.length > 0 && (
                    <div className={styles.cardTagsRow}>
                      {prod.tags.slice(0, 2).map((tag: string) => (
                        <span key={tag} className={styles.cardTagBadge}>
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <h3 onClick={() => openProductModal(prod)}>{prod.name}</h3>

                  <div
                    className={styles.cardRatingRow}
                    onClick={() => openProductModal(prod)}
                  >
                    <div className={styles.starsInline}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <FiStar
                          key={star}
                          size={14}
                          color="var(--fg-gold-text)"
                          fill={
                            star <= Math.round(prod.ratingAvg || 0)
                              ? 'var(--fg-gold-text)'
                              : 'none'
                          }
                        />
                      ))}
                    </div>
                    <span className={styles.ratingNumber}>
                      {prod.ratingAvg
                        ? Number(prod.ratingAvg).toFixed(1)
                        : 'Nuevo'}{' '}
                      ({prod.ratingCount || 0})
                    </span>
                  </div>

                  {hasDiscount ? (
                    <div className={styles.priceDiscountBlock}>
                      <div className={styles.oldPriceRow}>
                        <span className={styles.oldPriceStriked}>
                          ${pricing.basePrice.toLocaleString('es-CL')}
                        </span>
                        <span className={styles.discountPctPill}>
                          -{pricing.effectiveDiscount}% OFF
                        </span>
                      </div>
                      <span className={styles.price}>
                        ${pricing.finalPrice.toLocaleString('es-CL')}
                      </span>
                    </div>
                  ) : (
                    <span className={styles.price}>
                      ${pricing.basePrice.toLocaleString('es-CL')}
                    </span>
                  )}

                  <button
                    onClick={(e) => {
                      // data-attribute: styles.card trae 2 clases (composes fg-blue-card),
                      // así que no sirve como selector CSS.
                      const card = (e.currentTarget as HTMLElement).closest(
                        '[data-product-card]',
                      );
                      flyToCart(card?.querySelector('img'));
                      addToCart(prod, 1);
                    }}
                    className={styles.addBtn}
                  >
                    Añadir al Carrito
                  </button>
                </div>
              </div>
            );
          })}

          {!productsLoading && filteredProducts.length === 0 && (
            <div
              style={{
                gridColumn: '1/-1',
                textAlign: 'center',
                padding: '50px 20px',
                color: 'var(--fg-text-soft)',
                background: 'var(--fgt-bg-1a2035)',
                borderRadius: '16px',
              }}
            >
              <p style={{ fontSize: '1.1rem', marginBottom: '12px' }}>
                No se encontraron productos con estos filtros.
              </p>
              <button
                type="button"
                className={styles.favListBtn}
                style={{ margin: '0 auto' }}
                onClick={() => {
                  setSelectedCategory('Todos');
                  setSearchQuery('');
                  setSelectedMaxPrice(maxPriceLimit);
                }}
              >
                Restablecer Filtros
              </button>
            </div>
          )}
        </div>
      </section>

      {/* =======================================================
         MODAL DE "MIS PEDIDOS" (DESPACHO BLUEEXPRESS Y PUNTO DE RETIRO)
         ======================================================= */}
      {isOrdersModalOpen && (
        <div
          className={styles.modalOverlay}
          onClick={() => setIsOrdersModalOpen(false)}
        >
          <div
            className={styles.myOrdersModal}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.checkoutHeader}>
              <div className={styles.checkoutHeaderTitleGroup}>
                <span className={styles.stepPill}>SEGUIMIENTO EN VIVO</span>
                <h2>HISTORIAL Y ESTADO DE MIS PEDIDOS</h2>
              </div>
              <div
                style={{ display: 'flex', gap: '10px', alignItems: 'center' }}
              >
                <button
                  type="button"
                  className={styles.refreshOrdersBtn}
                  onClick={() =>
                    user && fetchMyOrders()
                  }
                  title="Actualizar estado"
                >
                  <FiRefreshCw size={16} />
                </button>
                <button
                  type="button"
                  className={styles.checkoutCloseBtn}
                  onClick={() => setIsOrdersModalOpen(false)}
                >
                  <FiX size={20} />
                </button>
              </div>
            </div>

            <div className={styles.ordersModalTabsBar}>
              <button
                type="button"
                onClick={() => setOrdersTab('delivery')}
                className={`${styles.ordersModalTabBtn} ${
                  ordersTab === 'delivery' ? styles.ordersModalTabActive : ''
                }`}
              >
                <FiTruck size={17} />
                <span>
                  Despacho a Domicilio • BlueExpress ({deliveryOrders.length})
                </span>
              </button>

              <button
                type="button"
                onClick={() => setOrdersTab('pickup')}
                className={`${styles.ordersModalTabBtn} ${
                  ordersTab === 'pickup' ? styles.ordersModalTabActive : ''
                }`}
              >
                <FiPackage size={17} />
                <span>
                  Punto de Retiro en Sucursal ({pickupOrders.length})
                </span>
              </button>
            </div>

            <div className={styles.ordersModalBody}>
              {loadingOrders ? (
                <div
                  aria-busy="true"
                  aria-label="Cargando tus pedidos"
                  style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '8px 0' }}
                >
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="fg-skeleton" style={{ height: 140 }} />
                  ))}
                </div>
              ) : ordersTab === 'delivery' ? (
                deliveryOrders.length > 0 ? (
                  <div className={styles.userOrdersStack}>
                    {deliveryOrders.map((ord, ordIdx) => {
                      const shipStatus =
                        ord.shippingStatus || 'pendiente_preparacion';
                      const isPreparing =
                        shipStatus === 'en_preparacion' ||
                        shipStatus === 'enviado_blueexpress';
                      const isDispatched =
                        shipStatus === 'enviado_blueexpress';
                      const currentStep = isDispatched ? 2 : isPreparing ? 1 : 0;
                      const items = ord.items || [];

                      return (
                        <article
                          key={ord.id}
                          className={styles.userOrderCard}
                          style={{ animationDelay: `${ordIdx * 70}ms` }}
                        >
                          <header className={styles.userOrderTopBar}>
                            <div className={styles.orderIdentity}>
                              <span className={styles.orderIdentityIcon}>
                                <FiTruck size={18} />
                              </span>
                              <div>
                                <span className={styles.orderFolioTag}>
                                  BOLETA SII #
                                  {ord.invoiceFolio ||
                                    ord.id.slice(0, 6).toUpperCase()}
                                </span>
                                <span className={styles.orderDateText}>
                                  <FiCalendar size={12} />
                                  {formatOrderDate(ord.createdAt)}
                                </span>
                              </div>
                            </div>
                            <div className={styles.orderTopRight}>
                              <span
                                className={`${styles.orderStatusPill} ${
                                  isDispatched
                                    ? styles.orderStatusBlue
                                    : styles.orderStatusGold
                                }`}
                              >
                                <i className={styles.orderStatusDot} />
                                {isDispatched
                                  ? 'En camino · BlueExpress'
                                  : isPreparing
                                  ? 'En preparación'
                                  : 'Pago confirmado'}
                              </span>
                              <strong className={styles.orderCardTotal}>
                                $
                                {Number(ord.totalAmount || 0).toLocaleString(
                                  'es-CL',
                                )}
                              </strong>
                            </div>
                          </header>

                          {renderOrderTracker(
                            [
                              {
                                title: 'Orden confirmada',
                                desc: 'Pago Webpay y Boleta SII emitida',
                                icon: <FiCheckCircle size={16} />,
                              },
                              {
                                title: 'En preparación',
                                desc: isPreparing
                                  ? 'Tu pedido está siendo embalado en bodega'
                                  : 'Pendiente de inicio de preparación',
                                icon: <FiPackage size={16} />,
                              },
                              {
                                title: 'Enviado a BlueExpress',
                                desc: isDispatched
                                  ? 'Orden derivada a la central de BlueExpress'
                                  : 'Te avisaremos por correo cuando salga',
                                icon: <FiTruck size={16} />,
                                tone: 'blue',
                              },
                            ],
                            currentStep,
                          )}

                          <div className={styles.orderDetailsGrid}>
                            <div className={styles.orderInfoBlock}>
                              <span className={styles.orderInfoLabel}>
                                <FiMapPin size={13} /> Dirección de entrega
                              </span>
                              <strong>
                                {ord.shippingAddress?.address || 'Domicilio'}
                              </strong>
                              <small>
                                {ord.shippingAddress?.comuna || ''}
                                {ord.shippingAddress?.region
                                  ? ` · ${ord.shippingAddress.region}`
                                  : ''}
                              </small>
                            </div>
                            <div className={styles.orderInfoBlock}>
                              <span className={styles.orderInfoLabel}>
                                <FiShoppingBag size={13} /> Productos (
                                {items.reduce(
                                  (n: number, it: { quantity?: number }) =>
                                    n + Number(it.quantity || 1),
                                  0,
                                )}
                                )
                              </span>
                              <ul className={styles.orderItemsList}>
                                {items.map(
                                  (
                                    it: { quantity?: number; name?: string },
                                    idx: number,
                                  ) => (
                                  <li key={idx}>
                                    <span className={styles.orderItemQty}>
                                      {it.quantity}x
                                    </span>
                                    <span className={styles.orderItemName}>
                                      {it.name}
                                    </span>
                                  </li>
                                  ),
                                )}
                              </ul>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className={styles.ordersEmptyBox}>
                    <span className={styles.ordersEmptyIcon}>
                      <FiTruck size={30} />
                    </span>
                    <strong>No tienes pedidos con despacho a domicilio</strong>
                    <small>
                      Cuando compres con envío a domicilio podrás ver aquí si tu
                      orden está en preparación o en BlueExpress.
                    </small>
                  </div>
                )
              ) : pickupOrders.length > 0 ? (
                <div className={styles.userOrdersStack}>
                  {pickupOrders.map((ord, ordIdx) => {
                    const isPickedUp = ord.pickupStatus === 'retirado';
                    const items = ord.items || [];
                    return (
                      <article
                        key={ord.id}
                        className={styles.userOrderCard}
                        style={{ animationDelay: `${ordIdx * 70}ms` }}
                      >
                        <header className={styles.userOrderTopBar}>
                          <div className={styles.orderIdentity}>
                            <span className={styles.orderIdentityIcon}>
                              <FiPackage size={18} />
                            </span>
                            <div>
                              <span className={styles.orderFolioTag}>
                                BOLETA SII #
                                {ord.invoiceFolio ||
                                  ord.id.slice(0, 6).toUpperCase()}
                              </span>
                              <span className={styles.orderDateText}>
                                <FiCalendar size={12} />
                                {formatOrderDate(ord.createdAt)}
                              </span>
                            </div>
                          </div>
                          <div className={styles.orderTopRight}>
                            <span
                              className={`${styles.orderStatusPill} ${
                                isPickedUp
                                  ? styles.orderStatusGreen
                                  : styles.orderStatusGold
                              }`}
                            >
                              <i className={styles.orderStatusDot} />
                              {isPickedUp
                                ? 'Retirado en sucursal'
                                : 'Listo para retiro con QR'}
                            </span>
                            <strong className={styles.orderCardTotal}>
                              $
                              {Number(ord.totalAmount || 0).toLocaleString(
                                'es-CL',
                              )}
                            </strong>
                          </div>
                        </header>

                        {renderOrderTracker(
                          [
                            {
                              title: 'Orden confirmada',
                              desc: 'Pago Webpay y Boleta SII emitida',
                              icon: <FiCheckCircle size={16} />,
                            },
                            {
                              title: 'Lista para retiro',
                              desc: isPickedUp
                                ? 'Pase QR validado en recepción'
                                : 'Presenta tu pase QR en recepción',
                              icon: <FiMaximize2 size={16} />,
                            },
                            {
                              title: 'Retirado en sucursal',
                              desc: isPickedUp
                                ? ord.pickedUpAt
                                  ? `Entregado el ${formatOrderDate(ord.pickedUpAt)}`
                                  : '¡Pedido entregado!'
                                : 'Esperando tu visita',
                              icon: <FiShoppingBag size={16} />,
                              tone: 'green',
                            },
                          ],
                          isPickedUp ? 2 : 1,
                        )}

                        <div className={styles.pickupOrderBody}>
                          <div className={styles.orderDetailsGrid}>
                            <div className={styles.orderInfoBlock}>
                              <span className={styles.orderInfoLabel}>
                                <FiMapPin size={13} /> Sucursal de retiro
                              </span>
                              <strong>
                                {ord.pickupBranch?.Nombre || 'FrameGym'}
                              </strong>
                              <small>
                                {[
                                  ord.pickupBranch?.Dirección,
                                  ord.pickupBranch?.Comuna,
                                ]
                                  .filter(Boolean)
                                  .join(', ')}
                              </small>
                            </div>
                            <div className={styles.orderInfoBlock}>
                              <span className={styles.orderInfoLabel}>
                                <FiShoppingBag size={13} /> Productos (
                                {items.reduce(
                                  (n: number, it: { quantity?: number }) =>
                                    n + Number(it.quantity || 1),
                                  0,
                                )}
                                )
                              </span>
                              <ul className={styles.orderItemsList}>
                                {items.map(
                                  (
                                    it: { quantity?: number; name?: string },
                                    idx: number,
                                  ) => (
                                  <li key={idx}>
                                    <span className={styles.orderItemQty}>
                                      {it.quantity}x
                                    </span>
                                    <span className={styles.orderItemName}>
                                      {it.name}
                                    </span>
                                  </li>
                                  ),
                                )}
                              </ul>
                            </div>
                          </div>

                          <div
                            className={`${styles.pickupQrPanel} ${
                              isPickedUp ? styles.pickupQrPanelUsed : ''
                            }`}
                          >
                            {ord.pickupCode ? (
                              <>
                                <span className={styles.pickupQrLabel}>
                                  {isPickedUp ? 'Pase canjeado' : 'Tu pase de retiro'}
                                </span>
                                <button
                                  type="button"
                                  className={styles.pickupQrFrame}
                                  onClick={() => setQrPreviewOrder(ord)}
                                  title="Ampliar código QR"
                                >
                                  <img
                                    src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=0&data=${encodeURIComponent(
                                      ord.pickupCode,
                                    )}`}
                                    alt={`Código QR de retiro ${ord.pickupCode}`}
                                    loading="lazy"
                                  />
                                  {!isPickedUp && (
                                    <span
                                      className={styles.pickupQrScanLine}
                                      aria-hidden="true"
                                    />
                                  )}
                                  {isPickedUp && (
                                    <span className={styles.pickupQrStamp}>
                                      <span>CANJEADO</span>
                                    </span>
                                  )}
                                </button>
                                <code className={styles.pickupQrCode}>
                                  {ord.pickupCode}
                                </code>
                                <button
                                  type="button"
                                  className={styles.viewQrInlineBtn}
                                  onClick={() => setQrPreviewOrder(ord)}
                                >
                                  <FiMaximize2 size={12} /> Ampliar QR
                                </button>
                              </>
                            ) : (
                              <span className={styles.pickupQrLabel}>
                                QR en generación…
                              </span>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className={styles.ordersEmptyBox}>
                  <span className={styles.ordersEmptyIcon}>
                    <FiPackage size={30} />
                  </span>
                  <strong>No tienes pedidos con Punto de Retiro en Sucursal</strong>
                  <small>
                    Elige “Punto de Retiro en Sucursal” al pagar para retirar
                    gratis con código QR.
                  </small>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL RÁPIDO PARA MOSTRAR EL QR DE UN PEDIDO DE RETIRO */}
      {qrPreviewOrder && (
        <div
          className={styles.modalOverlay}
          onClick={() => setQrPreviewOrder(null)}
        >
          <div
            className={styles.qrSuccessModal}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className={styles.detailCloseBtn}
              onClick={() => setQrPreviewOrder(null)}
            >
              <FiX size={22} />
            </button>
            <h2 className={styles.qrSuccessTitle}>
              PASE DE RETIRO EN SUCURSAL
            </h2>
            <p className={styles.qrSuccessSubtitle}>
              Presenta este código en recepción de{' '}
              <strong>
                {qrPreviewOrder.pickupBranch?.Nombre || 'tu sucursal'}
              </strong>
            </p>
            <div className={styles.qrCardBox}>
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(
                  qrPreviewOrder.pickupCode,
                )}`}
                alt="QR Retiro"
                className={styles.qrImageDisplay}
              />
              <div className={styles.qrCodeText}>
                {qrPreviewOrder.pickupCode}
              </div>
            </div>
            <button
              className={styles.payBtn}
              onClick={() => setQrPreviewOrder(null)}
            >
              Cerrar Pase QR
            </button>
          </div>
        </div>
      )}

      {/* --- SUPER-MODAL DE PRODUCTO + RESEÑAS --- */}
      {productToView && (
        <div
          className={styles.modalOverlay}
          onClick={() => setProductToView(null)}
        >
          <div
            className={styles.productDetailModal}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className={`${styles.detailCloseBtn} ${styles.detailCloseBtnFloating}`}
              onClick={() => setProductToView(null)}
              aria-label="Cerrar detalle del producto"
            >
              <FiX size={20} />
            </button>

            <div className={styles.detailScrollArea}>
            {(() => {
              const modalPricing = getEffectiveProductPricing(productToView);
              return (
                <div className={styles.detailTopGrid}>
                  <div className={styles.detailImageSide}>
                    <img
                      ref={detailImgRef}
                      src={productToView.imageUrl || '/placeholder.png'}
                      alt={productToView.name}
                    />
                  </div>

                  <div className={styles.detailInfoSide}>
                    <div className={styles.detailBrandRow}>
                      <span className={styles.brand}>FRAMEGYM SELECT</span>
                      <span
                        className={
                          Number(productToView.stock) > 0
                            ? styles.inStockBadge
                            : styles.outStockBadge
                        }
                      >
                        <FiPackage style={{ marginRight: 5 }} />
                        {Number(productToView.stock) > 0
                          ? `Stock disponible (${productToView.stock} un.)`
                          : 'Sin Stock'}
                      </span>
                    </div>

                    <h2 className={styles.detailTitle}>{productToView.name}</h2>

                    <div className={styles.detailRatingRow}>
                      <strong className={styles.detailRatingNum}>
                        {productToView.ratingAvg
                          ? Number(productToView.ratingAvg).toFixed(1)
                          : '5.0'}
                      </strong>
                      <div
                        className={`${styles.starsInline} ${styles.starsAnimatedRow}`}
                      >
                        {[1, 2, 3, 4, 5].map((s) => (
                          <FiStar
                            key={s}
                            size={18}
                            color="var(--fg-gold-text)"
                            className={styles.starPopIn}
                            style={{ animationDelay: `${120 + s * 90}ms` }}
                            fill={
                              s <=
                              Math.round(
                                productToView.ratingAvg
                                  ? Number(productToView.ratingAvg)
                                  : 5,
                              )
                                ? 'var(--fg-gold-text)'
                                : 'none'
                            }
                          />
                        ))}
                      </div>
                      <span className={styles.detailReviewsCount}>
                        {productToView.ratingCount || 0} valoraciones de
                        clientes
                      </span>
                    </div>

                    <div className={styles.detailPriceRow}>
                      {modalPricing.effectiveDiscount > 0 && (
                        <span className={styles.oldPriceStriked}>
                          ${modalPricing.basePrice.toLocaleString('es-CL')}
                        </span>
                      )}
                      <span className={styles.detailPrice}>
                        ${modalPricing.finalPrice.toLocaleString('es-CL')}
                      </span>
                      {modalPricing.effectiveDiscount > 0 && (
                        <span className={styles.discountPctPill}>
                          -{modalPricing.effectiveDiscount}% OFF
                        </span>
                      )}
                      <span className={styles.pickupFreeBadge}>
                        <FiZap /> RETIRO GRATIS EN SUCURSAL
                      </span>
                    </div>

                    {Array.isArray(productToView.tags) &&
                      productToView.tags.length > 0 && (
                        <div className={styles.detailTagsWrapper}>
                          {productToView.tags.map((t: string) => (
                            <span key={t} className={styles.cardTagBadge}>
                              {t}
                            </span>
                          ))}
                        </div>
                      )}

                    <p className={styles.detailDesc}>
                      {productToView.description ||
                        'Sin descripción disponible para este producto.'}
                    </p>

                    <div className={styles.detailPurchaseRow}>
                      <div className={styles.qtySelectorBig}>
                        <button
                          type="button"
                          onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                          disabled={modalQty <= 1}
                        >
                          -
                        </button>
                        <span>{modalQty}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setModalQty((q) =>
                              Math.min(Number(productToView.stock || 99), q + 1),
                            )
                          }
                          disabled={
                            modalQty >= Number(productToView.stock || 1)
                          }
                        >
                          +
                        </button>
                      </div>

                      <button
                        className={styles.addBtn}
                        style={{ marginTop: 0, flex: 1 }}
                        onClick={() => {
                          flyToCart(detailImgRef.current);
                          addToCart(productToView, modalQty);
                          setProductToView(null);
                        }}
                      >
                        Agregar al Carrito — $
                        {(
                          modalPricing.finalPrice * modalQty
                        ).toLocaleString('es-CL')}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className={styles.modalReviewsSection}>
              <div className={styles.modalReviewsGrid}>
                <div className={styles.reviewFormBox}>
                  <div className={styles.ratingSummaryCompact}>
                    <div
                      className={`${styles.ratingScoreCircle} ${styles.ratingScoreGlow}`}
                    >
                      <strong>
                        {productToView.ratingAvg
                          ? Number(productToView.ratingAvg).toFixed(1)
                          : '0.0'}
                      </strong>
                      <span>de 5.0</span>
                    </div>
                    <div className={styles.ratingBarsList}>
                      {[5, 4, 3, 2, 1].map((level) => {
                        const count = productReviews.filter(
                          (r) => Number(r.rating) === level,
                        ).length;
                        const pct =
                          productReviews.length > 0
                            ? Math.round((count / productReviews.length) * 100)
                            : 0;
                        return (
                          <div key={level} className={styles.ratingBarRow}>
                            <span>{level} ★</span>
                            <div className={styles.ratingBarTrack}>
                              <div
                                className={styles.ratingBarFill}
                                style={{
                                  width: `${pct}%`,
                                  animationDelay: `${(5 - level) * 90}ms`,
                                }}
                              />
                            </div>
                            <small>{count}</small>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <form
                    onSubmit={handleSubmitReview}
                    className={styles.reviewForm}
                  >
                    <h4>
                      <FiMessageSquare
                        style={{ marginRight: 6, verticalAlign: 'middle' }}
                      />
                      {hasExistingReview
                        ? 'Editar tu Reseña'
                        : 'Deja tu Calificación y Reseña'}
                    </h4>
                    <span className={styles.reviewRuleHint}>
                      {hasExistingReview
                        ? 'Ya calificaste este producto. Puedes actualizar tus estrellas o comentario.'
                        : 'Solo se permite 1 reseña por usuario.'}
                    </span>

                    <div className={styles.interactiveStars}>
                      {[1, 2, 3, 4, 5].map((star) => {
                        const active = (hoverRating || myRating) >= star;
                        return (
                          <button
                            key={star}
                            type="button"
                            onMouseEnter={() => setHoverRating(star)}
                            onMouseLeave={() => setHoverRating(0)}
                            onClick={() => setMyRating(star)}
                            className={`${styles.starBtn} ${
                              active ? styles.starBtnActive : ''
                            }`}
                            aria-label={`${star} estrella${star === 1 ? '' : 's'}`}
                          >
                            <FiStar
                              key={`${star}-${myRating}`}
                              size={26}
                              color="var(--fg-gold-text)"
                              fill={active ? 'var(--fg-gold-text)' : 'none'}
                              className={
                                star <= myRating ? styles.starPicked : undefined
                              }
                              style={{ animationDelay: `${star * 55}ms` }}
                            />
                          </button>
                        );
                      })}
                      <span className={styles.selectedStarLabel}>
                        {myRating} de 5 estrellas
                      </span>
                    </div>

                    <textarea
                      className={styles.reviewTextarea}
                      placeholder="Escribe tu opinión sobre calidad, sabor o resultados del producto..."
                      value={myComment}
                      onChange={(e) => setMyComment(e.target.value)}
                      rows={3}
                      required
                    />

                    <button
                      type="submit"
                      disabled={submittingReview}
                      className={styles.payBtn}
                    >
                      {submittingReview
                        ? 'Guardando...'
                        : hasExistingReview
                        ? 'Actualizar mi Reseña'
                        : 'Publicar Reseña'}
                    </button>
                  </form>
                </div>

                <div className={styles.reviewsListColumn}>
                  <h4 className={styles.reviewsListHeading}>
                    Opiniones de Clientes ({productReviews.length})
                  </h4>

                  {loadingReviews ? (
                    <div
                      aria-busy="true"
                      aria-label="Cargando opiniones"
                      style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                    >
                      {[0, 1].map((i) => (
                        <div key={i} className="fg-skeleton" style={{ height: 72 }} />
                      ))}
                    </div>
                  ) : productReviews.length === 0 ? (
                    <div className={styles.emptyReviewsBox}>
                      <FiStar size={30} color="var(--fg-gold-text)" />
                      <p
                        style={{
                          margin: '10px 0 4px 0',
                          color: 'white',
                          fontWeight: 800,
                        }}
                      >
                        Aún no hay reseñas en este producto
                      </p>
                      <small>
                        ¡Sé el primero en calificarlo usando el formulario!
                      </small>
                    </div>
                  ) : (
                    <div className={styles.reviewsScrollArea}>
                      {productReviews.map((rev) => (
                        <div
                          key={rev.id}
                          className={`${styles.reviewItemCard} ${
                            rev.userId === user?.uid
                              ? styles.myReviewHighlight
                              : ''
                          }`}
                        >
                          <div className={styles.reviewHeader}>
                            <div>
                              <strong className={styles.reviewerName}>
                                {rev.userName || 'Atleta FrameGym'}
                              </strong>
                              {rev.userId === user?.uid && (
                                <span className={styles.myReviewBadge}>
                                  <FiCheckCircle size={11} /> Tu reseña
                                </span>
                              )}
                            </div>
                            <span className={styles.reviewDate}>
                              {rev.updatedAt
                                ? new Date(rev.updatedAt).toLocaleDateString(
                                    'es-CL',
                                  )
                                : ''}
                            </span>
                          </div>

                          <div
                            className={styles.starsInline}
                            style={{ margin: '6px 0 8px 0' }}
                          >
                            {[1, 2, 3, 4, 5].map((s) => (
                              <FiStar
                                key={s}
                                size={14}
                                color="var(--fg-gold-text)"
                                className={styles.starPopIn}
                                style={{ animationDelay: `${s * 70}ms` }}
                                fill={
                                  s <= Number(rev.rating) ? '#fbbf24' : 'none'
                                }
                              />
                            ))}
                          </div>

                          <p className={styles.reviewCommentText}>
                            {rev.comment}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* Drawer del Carrito */}
      {isCartOpen && (
        <div className={styles.overlay} onClick={() => setIsCartOpen(false)}>
          <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>
            <div className={styles.cartHeader}>
              <div className={styles.cartHeaderTitle}>
                <span className={styles.cartHeaderIcon}>
                  <FiShoppingCart size={18} />
                </span>
                <div>
                  <h2>Tu Carrito</h2>
                  <small>
                    {cart.length === 0
                      ? 'Aún no agregas productos'
                      : `${cart.reduce(
                          (sum, it) => sum + Number(it.quantity || 1),
                          0,
                        )} unidades · ${cart.length} producto${
                          cart.length === 1 ? '' : 's'
                        }`}
                  </small>
                </div>
              </div>
              <button
                className={styles.closeBtn}
                onClick={() => setIsCartOpen(false)}
              >
                <FiX />
              </button>
            </div>
            <div className={styles.cartItemsWrap}>
            <div className={styles.cartWatermark} aria-hidden="true">
              <span className={styles.cartWatermarkGlow} />
              <FiShoppingCart />
            </div>
            <div className={styles.cartItems}>
              {cart.length === 0 ? (
                <div className={styles.cartEmptyState}>
                  <div className={styles.cartEmptyIcon}>
                    <FiShoppingCart size={34} />
                  </div>
                  <strong>Tu carrito está vacío</strong>
                  <p>
                    Explora la tienda y añade suplementos o accesorios para
                    potenciar tu entrenamiento.
                  </p>
                  <button
                    type="button"
                    className={styles.cartEmptyCta}
                    onClick={() => setIsCartOpen(false)}
                  >
                    Seguir comprando <FiArrowRight size={15} />
                  </button>
                </div>
              ) : (
                cart.map((item, idx) => (
                  <div
                    key={item.productId || idx}
                    className={styles.cartItem}
                    style={{ animationDelay: `${idx * 60}ms` }}
                  >
                    <img src={item.image} alt={item.name} />
                    <div className={styles.itemInfo}>
                      <div className={styles.itemTitle}>{item.name}</div>
                      <div className={styles.itemPrice}>
                        ${Number(item.price).toLocaleString('es-CL')}
                      </div>
                      <div className={styles.qtyControl}>
                        <button
                          className={styles.qtyBtn}
                          onClick={() =>
                            updateQuantity(item.productId, item.quantity - 1)
                          }
                        >
                          -
                        </button>
                        <span className={styles.qtyValue}>{item.quantity}</span>
                        <button
                          className={styles.qtyBtn}
                          onClick={() =>
                            updateQuantity(item.productId, item.quantity + 1)
                          }
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      className={styles.cartRemoveBtn}
                      onClick={() => removeFromCart(item.productId)}
                      aria-label={`Quitar ${item.name} del carrito`}
                    >
                      <FiTrash2 size={18} />
                    </button>
                  </div>
                ))
              )}
            </div>
            </div>
            <div className={styles.footer}>
              <div className={styles.totalRow}>
                <span className={styles.totalLabel}>Total</span>
                <span className={styles.totalAmount}>
                  ${totalCart.toLocaleString('es-CL')}
                </span>
              </div>
              <button
                className={styles.checkoutBtn}
                onClick={() => {
                  setIsCartOpen(false);
                  setCheckoutStep(1);
                  setIsCheckoutOpen(true);
                }}
                disabled={cart.length === 0}
              >
                Proceder al Pago con Webpay
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE CHECKOUT DARK PREMIUM CON TRANSBANK WEBPAY PLUS Y TARJETAS DE PRUEBA */}
      {isCheckoutOpen && (
        <div
          className={styles.modalOverlay}
          onClick={() => !loadingPay && setIsCheckoutOpen(false)}
        >
          <div
            className={styles.checkoutModal}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.checkoutHeader}>
              <div className={styles.checkoutHeaderTitleGroup}>
                <span className={styles.stepPill}>
                  {checkoutStep === 1 ? 'PASO 1 DE 2' : 'PASO 2 DE 2 • WEBPAY'}
                </span>
                <h2>
                  {checkoutStep === 1
                    ? 'MODALIDAD DE ENTREGA Y CONTACTO'
                    : 'PASARELA OFICIAL TRANSBANK WEBPAY PLUS'}
                </h2>
              </div>
              <button
                type="button"
                disabled={loadingPay}
                className={styles.checkoutCloseBtn}
                onClick={() => setIsCheckoutOpen(false)}
              >
                <FiX size={20} />
              </button>
            </div>

            <div className={styles.checkoutBody}>
              <div className={styles.formSection}>
                {checkoutStep === 1 ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (user?.uid) {
                        localStorage.setItem(
                          `framegym_contact_${user.uid}`,
                          JSON.stringify(shippingForm),
                        );
                      }
                      setCheckoutStep(2);
                    }}
                    className={styles.formGrid}
                  >
                    <div className={styles.fullWidth}>
                      <label className={styles.inputLabel}>
                        Selecciona cómo deseas recibir tu compra
                      </label>
                      <div className={styles.deliveryToggleGroup}>
                        <button
                          type="button"
                          className={`${styles.deliveryTabBtn} ${
                            deliveryMethod === 'pickup'
                              ? styles.deliveryTabActive
                              : ''
                          }`}
                          onClick={() => setDeliveryMethod('pickup')}
                        >
                          <FiPackage size={18} />
                          <div>
                            <strong>Punto de Retiro en Sucursal</strong>
                            <small>Retira con código QR en tu sede</small>
                          </div>
                        </button>
                        <button
                          type="button"
                          className={`${styles.deliveryTabBtn} ${
                            deliveryMethod === 'delivery'
                              ? styles.deliveryTabActive
                              : ''
                          }`}
                          onClick={() => setDeliveryMethod('delivery')}
                        >
                          <FiTruck size={18} />
                          <div>
                            <strong>Despacho a Domicilio</strong>
                            <small>Envío por BlueExpress a tu dirección</small>
                          </div>
                        </button>
                      </div>
                    </div>

                    <div className={styles.fullWidth}>
                      <div className={styles.inputGroup}>
                        <label className={styles.inputLabel}>
                          Nombre Completo
                        </label>
                        <div className={styles.inputWrapper}>
                          <span className={styles.inputIcon}>
                            <FiUser />
                          </span>
                          <input
                            className={styles.input}
                            required
                            value={shippingForm.fullName}
                            onChange={(e) =>
                              setShippingForm({
                                ...shippingForm,
                                fullName: e.target.value,
                              })
                            }
                          />
                        </div>
                      </div>
                    </div>

                    <div className={styles.inputGroup}>
                      <label className={styles.inputLabel}>RUT</label>
                      <div className={styles.inputWrapper}>
                        <input
                          className={styles.input}
                          required
                          value={shippingForm.rut}
                          onChange={(e) =>
                            setShippingForm({
                              ...shippingForm,
                              rut: e.target.value,
                            })
                          }
                          placeholder="12.345.678-9"
                          style={{ paddingLeft: 15 }}
                        />
                      </div>
                    </div>

                    <div className={styles.inputGroup}>
                      <label className={styles.inputLabel}>Teléfono</label>
                      <div className={styles.inputWrapper}>
                        <span className={styles.inputIcon}>
                          <FiPhone />
                        </span>
                        <input
                          className={styles.input}
                          required
                          value={shippingForm.phone}
                          onChange={(e) =>
                            setShippingForm({
                              ...shippingForm,
                              phone: e.target.value,
                            })
                          }
                          placeholder="+569..."
                        />
                      </div>
                    </div>

                    <div className={styles.fullWidth}>
                      <div className={styles.inputGroup}>
                        <label className={styles.inputLabel}>
                          Correo Electrónico (Aquí enviaremos tu Boleta SII PDF
                          y Voucher Webpay)
                        </label>
                        <div className={styles.inputWrapper}>
                          <span className={styles.inputIcon}>
                            <FiMail />
                          </span>
                          <input
                            type="email"
                            className={styles.input}
                            required
                            value={shippingForm.email}
                            onChange={(e) =>
                              setShippingForm({
                                ...shippingForm,
                                email: e.target.value,
                              })
                            }
                          />
                        </div>
                      </div>
                    </div>

                    {deliveryMethod === 'pickup' ? (
                      <div className={styles.fullWidth}>
                        <div className={styles.pickupBox}>
                          <div className={styles.pickupHeaderBadge}>
                            <FiMapPin /> SELECCIÓN DE PUNTO DE RETIRO FRAMEGYM
                          </div>
                          <label className={styles.inputLabel}>
                            Elige la Sucursal de Retiro (Tu sede actual aparece
                            destacada primero)
                          </label>
                          <select
                            className={styles.input}
                            value={selectedBranchId}
                            onChange={(e) => {
                              setSelectedBranchId(e.target.value);
                              localStorage.setItem(
                                'framegym_selected_branch',
                                e.target.value,
                              );
                            }}
                            required
                          >
                            {sucursales.map((branch) => (
                              <option key={branch.id} value={branch.id}>
                                {branch.id === recommendedBranchId
                                  ? `★ RECOMENDADA (TU SEDE ACTUAL): ${branch.Nombre} — ${branch.Comuna}`
                                  : `${branch.Nombre} — ${branch.Comuna}`}
                              </option>
                            ))}
                          </select>

                          {activePickupBranch && (
                            <div className={styles.pickupBranchInfo}>
                              <div>
                                <strong>{activePickupBranch.Nombre}</strong>
                                {activePickupBranch.id ===
                                  recommendedBranchId && (
                                  <span className={styles.recommendedTag}>
                                    Sede Recomendada
                                  </span>
                                )}
                                <p>
                                  Dirección: {activePickupBranch.Dirección},{' '}
                                  {activePickupBranch.Comuna}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className={styles.inputGroup}>
                          <label className={styles.inputLabel}>Región</label>
                          <select
                            className={styles.input}
                            required
                            value={shippingForm.region}
                            onChange={(e) =>
                              setShippingForm({
                                ...shippingForm,
                                region: e.target.value,
                                comuna: '',
                              })
                            }
                          >
                            <option value="">Seleccione...</option>
                            {regiones.map((r) => (
                              <option key={r.region} value={r.region}>
                                {r.region}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className={styles.inputGroup}>
                          <label className={styles.inputLabel}>Comuna</label>
                          <select
                            className={styles.input}
                            required
                            value={shippingForm.comuna}
                            onChange={(e) =>
                              setShippingForm({
                                ...shippingForm,
                                comuna: e.target.value,
                              })
                            }
                            disabled={!shippingForm.region}
                          >
                            <option value="">Seleccione...</option>
                            {shippingForm.region &&
                              regiones
                                .find((r) => r.region === shippingForm.region)
                                ?.comunas.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                          </select>
                        </div>
                        <div className={styles.fullWidth}>
                          <div className={styles.inputGroup}>
                            <label className={styles.inputLabel}>
                              Dirección
                            </label>
                            <div className={styles.inputWrapper}>
                              <span className={styles.inputIcon}>
                                <FiMapPin />
                              </span>
                              <input
                                className={styles.input}
                                required
                                value={shippingForm.address}
                                onChange={(e) =>
                                  setShippingForm({
                                    ...shippingForm,
                                    address: e.target.value,
                                  })
                                }
                              />
                            </div>
                          </div>
                        </div>
                      </>
                    )}

                    <div
                      className={styles.fullWidth}
                      style={{ marginTop: 12 }}
                    >
                      <button
                        type="submit"
                        className={styles.payBtnWithArrow}
                      >
                        <span>Continuar a Transbank Webpay Plus</span>
                        <span className={styles.eventArrowCircle}>
                          <FiArrowRight size={16} strokeWidth={2.8} />
                        </span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleFinalPayment}>
                    <div className={styles.secureBadgeBanner}>
                      <FiShield
                        size={18}
                        style={{ color: 'var(--fgt-text-34d399)', flexShrink: 0 }}
                      />
                      <span>
                        Pasarela Oficial{' '}
                        <strong>Transbank Webpay Plus REST</strong> • Boleta
                        Electrónica SII (DTE 39), Voucher y Pase QR enviados a{' '}
                        <strong>{shippingForm.email}</strong>
                      </span>
                    </div>

                    <div className={styles.creditCardVisual}>
                      <div className={styles.cardVisualTop}>
                        <div className={styles.cardChip}></div>
                        <span className={styles.cardBrandTag}>
                          TRANSBANK WEBPAY PLUS
                        </span>
                      </div>
                      <div
                        className={styles.cardVisualNumber}
                        style={{ fontSize: '1.12rem', letterSpacing: '1.2px' }}
                      >
                        REDCOMPRA DÉBITO • CRÉDITO • PREPAGO
                      </div>
                      <div className={styles.cardVisualBottom}>
                        <div>
                          <span className={styles.cardMetaLabel}>CLIENTE</span>
                          <p className={styles.cardMetaValue}>
                            {shippingForm.fullName || userProfileName}
                          </p>
                        </div>
                        <div>
                          <span className={styles.cardMetaLabel}>RUT</span>
                          <p className={styles.cardMetaValue}>
                            {shippingForm.rut || '11111111-1'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* RECUADRO DE TARJETAS DE PRUEBA TRANSBANK (CRÉDITO Y DÉBITO) */}
                    <div
                      className={styles.savedCardBanner}
                      style={{
                        flexDirection: 'column',
                        alignItems: 'stretch',
                        gap: '10px',
                        borderStyle: 'dashed',
                        borderColor: 'rgba(251, 191, 36, 0.45)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          color: 'var(--fg-gold-text)',
                          fontWeight: 800,
                          fontSize: '0.76rem',
                          textTransform: 'uppercase',
                        }}
                      >
                        <FiCreditCard size={15} />
                        <span>
                          Tarjetas Oficiales de Prueba Transbank (Integración)
                        </span>
                      </div>

                      {/* TARJETA CRÉDITO APROBADA */}
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          background: 'var(--fgt-bg-070b16)',
                          padding: '8px 12px',
                          borderRadius: '10px',
                          border: '1px solid rgba(255, 255, 255, 0.08)',
                        }}
                      >
                        <div>
                          <small
                            style={{
                              display: 'block',
                              fontSize: '0.62rem',
                              color: 'var(--fg-text-muted)',
                            }}
                          >
                            VISA CRÉDITO APROBADA
                          </small>
                          <strong
                            style={{
                              fontFamily: 'monospace',
                              fontSize: '0.95rem',
                              color: 'var(--fg-text)',
                              letterSpacing: '1px',
                            }}
                          >
                            4051 8856 0044 6623
                          </strong>
                        </div>
                        <button
                          type="button"
                          className={styles.autofillCardBtn}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                          onClick={() =>
                            handleCopyTestCard(
                              '4051885600446623',
                              'Tarjeta Visa Crédito',
                            )
                          }
                        >
                          <FiCopy size={12} /> Copiar Crédito
                        </button>
                      </div>

                      {/* TARJETA DÉBITO REDCOMPRA APROBADA */}
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          background: 'var(--fgt-bg-070b16)',
                          padding: '8px 12px',
                          borderRadius: '10px',
                          border: '1px solid rgba(255, 255, 255, 0.08)',
                        }}
                      >
                        <div>
                          <small
                            style={{
                              display: 'block',
                              fontSize: '0.62rem',
                              color: 'var(--fg-text-muted)',
                            }}
                          >
                            REDCOMPRA DÉBITO APROBADA
                          </small>
                          <strong
                            style={{
                              fontFamily: 'monospace',
                              fontSize: '0.95rem',
                              color: 'var(--fg-text)',
                              letterSpacing: '1px',
                            }}
                          >
                            4051 8842 3993 7763
                          </strong>
                        </div>
                        <button
                          type="button"
                          className={styles.autofillCardBtn}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                          onClick={() =>
                            handleCopyTestCard(
                              '4051884239937763',
                              'Tarjeta Redcompra Débito',
                            )
                          }
                        >
                          <FiCopy size={12} /> Copiar Débito
                        </button>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '8px',
                          fontSize: '0.76rem',
                          color: 'var(--fg-text-soft)',
                          borderTop: '1px solid rgba(255,255,255,0.08)',
                          paddingTop: '8px',
                        }}
                      >
                        <span>
                          Fecha: <strong>12/28</strong>
                        </span>
                        <span>
                          CVV: <strong>123</strong>
                        </span>
                        <span>
                          RUT Banco: <strong>11111111-1</strong>
                        </span>
                        <span>
                          Clave Banco: <strong>123</strong>
                        </span>
                      </div>
                    </div>

                    <div className={styles.formGrid} style={{ marginTop: 22 }}>
                      <button
                        type="button"
                        disabled={loadingPay}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setCheckoutStep(1);
                        }}
                        className={styles.cancelBtn}
                      >
                        ATRÁS
                      </button>
                      <button
                        type="submit"
                        disabled={loadingPay}
                        className={styles.payBtn}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '8px',
                        }}
                      >
                        <FiExternalLink size={16} />
                        <span>
                          {loadingPay
                            ? 'CONECTANDO CON WEBPAY...'
                            : `IR A WEBPAY PLUS ($${totalCart.toLocaleString(
                                'es-CL',
                              )})`}
                        </span>
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className={styles.summarySection}>
                <div className={styles.summaryCard}>
                  <div className={styles.summaryCardHeader}>
                    <FiZap style={{ color: 'var(--fg-gold-text)' }} /> RESUMEN DE TU PEDIDO
                  </div>

                  <div className={styles.summaryPlanBanner}>
                    <span className={styles.summaryPlanBadge}>
                      {deliveryMethod === 'pickup'
                        ? 'RETIRO CON QR'
                        : 'DESPACHO BLUEEXPRESS'}
                    </span>
                    <h4>
                      {deliveryMethod === 'pickup'
                        ? activePickupBranch?.Nombre || 'Sucursal FrameGym'
                        : shippingForm.comuna || 'Envío a Domicilio'}
                    </h4>
                    <p>
                      {deliveryMethod === 'pickup'
                        ? `${activePickupBranch?.Dirección || ''}, ${
                            activePickupBranch?.Comuna || ''
                          }`
                        : shippingForm.address ||
                          'Dirección indicada en el Paso 1'}
                    </p>
                  </div>

                  <div className={styles.summaryItemsScroll}>
                    {cart.map((item) => (
                      <div key={item.productId} className={styles.summaryRow}>
                        <span>
                          <strong>{item.quantity}x</strong> {item.name}
                        </span>
                        <strong>
                          $
                          {(item.price * item.quantity).toLocaleString(
                            'es-CL',
                          )}
                        </strong>
                      </div>
                    ))}
                  </div>

                  <div className={styles.summaryRow} style={{ marginTop: 10 }}>
                    <span>Documento Tributario</span>
                    <strong style={{ color: 'var(--fg-gold-text)' }}>
                      Boleta SII (DTE 39)
                    </strong>
                  </div>

                  <div className={styles.summaryRow}>
                    <span>
                      {deliveryMethod === 'pickup'
                        ? 'Retiro en Sucursal'
                        : 'Costo de Despacho'}
                    </span>
                    <strong style={{ color: 'var(--fgt-text-34d399)' }}>GRATIS</strong>
                  </div>

                  <div className={styles.totalBig}>
                    <span>TOTAL A PAGAR</span>
                    <span className={styles.totalBigPrice}>
                      ${totalCart.toLocaleString('es-CL')}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE COMPRA CONFIRMADA POR TRANSBANK WEBPAY PLUS + BOLETA SII + PASE QR */}
      {completedOrder && (
        <div
          className={styles.modalOverlay}
          onClick={() => setCompletedOrder(null)}
        >
          <div
            className={styles.qrSuccessModal}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className={styles.detailCloseBtn}
              onClick={() => setCompletedOrder(null)}
            >
              <FiX size={22} />
            </button>

            <div className={styles.qrSuccessIcon}>
              <FiCheckCircle size={48} color="var(--fgt-text-10b981)" />
            </div>
            <h2 className={styles.qrSuccessTitle}>
              ¡COMPRA CONFIRMADA EN WEBPAY!
            </h2>
            <p className={styles.qrSuccessSubtitle}>
              Hemos enviado tu{' '}
              <strong>
                Boleta Electrónica SII PDF (Folio Nº {completedOrder.folio})
              </strong>{' '}
              con tu Voucher Transbank a <strong>{completedOrder.email}</strong>.
            </p>

            <div
              style={{
                background: 'var(--fgt-bg-090d1a)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '12px',
                padding: '12px 16px',
                marginBottom: '18px',
                textAlign: 'left',
                fontSize: '0.82rem',
                color: 'var(--fg-text-soft)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Folio Boleta SII (DTE 39):</span>
                <strong style={{ color: 'var(--fg-gold-text)' }}>
                  Nº {completedOrder.folio}
                </strong>
              </div>
              {completedOrder.siiTrackId && (
                <div
                  style={{ display: 'flex', justifyContent: 'space-between' }}
                >
                  <span>Track ID SII:</span>
                  <strong style={{ color: 'var(--fg-text)' }}>
                    {completedOrder.siiTrackId}
                  </strong>
                </div>
              )}
              {completedOrder.buyOrder && (
                <div
                  style={{ display: 'flex', justifyContent: 'space-between' }}
                >
                  <span>Orden Transbank:</span>
                  <strong style={{ color: 'var(--fg-text)' }}>
                    {completedOrder.buyOrder}
                  </strong>
                </div>
              )}
              {completedOrder.authorizationCode && (
                <div
                  style={{ display: 'flex', justifyContent: 'space-between' }}
                >
                  <span>Código Autorización:</span>
                  <strong style={{ color: 'var(--fgt-text-34d399)' }}>
                    {completedOrder.authorizationCode}
                  </strong>
                </div>
              )}
              {completedOrder.paymentType && (
                <div
                  style={{ display: 'flex', justifyContent: 'space-between' }}
                >
                  <span>Medio de Pago:</span>
                  <strong style={{ color: 'var(--fg-text)' }}>
                    {completedOrder.paymentType} ••••{' '}
                    {completedOrder.cardLast4}
                  </strong>
                </div>
              )}
              {completedOrder.montoNeto ? (
                <div
                  style={{ display: 'flex', justifyContent: 'space-between' }}
                >
                  <span>Neto / IVA (19%):</span>
                  <strong style={{ color: 'var(--fg-text)' }}>
                    ${completedOrder.montoNeto.toLocaleString('es-CL')} / $
                    {(completedOrder.montoIva || 0).toLocaleString('es-CL')}
                  </strong>
                </div>
              ) : null}
            </div>

            {completedOrder.deliveryMethod === 'pickup' &&
              completedOrder.pickupQrDataUrl && (
                <div className={styles.qrCardBox}>
                  <span className={styles.qrBadgeTitle}>
                    PASE QR PARA PUNTO DE RETIRO
                  </span>
                  <img
                    src={completedOrder.pickupQrDataUrl}
                    alt="Código QR de Retiro"
                    className={styles.qrImageDisplay}
                  />
                  <div className={styles.qrCodeText}>
                    {completedOrder.pickupCode}
                  </div>
                  <p className={styles.qrBranchText}>
                    Sede de retiro:{' '}
                    <strong>{completedOrder.pickupBranch?.Nombre}</strong> (
                    {completedOrder.pickupBranch?.Dirección},{' '}
                    {completedOrder.pickupBranch?.Comuna})
                  </p>
                </div>
              )}

            <button
              className={styles.payBtn}
              onClick={() => setCompletedOrder(null)}
            >
              Entendido
            </button>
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

      <FrameBotChat
        userId={user?.uid}
        userName={userProfileName}
        currentBranchId={selectedBranchId}
        onViewProduct={(prod) => openProductModal(prod)}
        onAddToCart={(prod, qty) => {
          bumpCart();
          addToCart(prod, qty || 1);
        }}
      />

      {(() => {
        const cartUnits = cart.reduce(
          (sum, item) => sum + Number(item.quantity || 1),
          0,
        );
        return (
          <button
            ref={cartBtnRef}
            type="button"
            className={`${styles.floatingCartBtn} ${
              cartUnits > 0 ? styles.floatingCartBtnFilled : ''
            }`}
            onClick={() => setIsCartOpen(true)}
            data-tour="tienda-carrito"
            aria-label={`Abrir carrito (${cartUnits} productos)`}
            title="Ver mi carrito"
          >
            <span className={styles.floatingCartAura} aria-hidden="true" />
            <span className={styles.floatingCartRing} aria-hidden="true" />
            <span
              key={`bump-${cartBumpKey}`}
              className={`${styles.floatingCartCore} ${
                cartBumpKey > 0 ? styles.floatingCartBump : ''
              }`}
            >
              <FiShoppingCart size={28} className={styles.floatingCartIcon} />
            </span>
            {cartUnits > 0 && (
              <span
                key={`badge-${cartUnits}`}
                className={styles.floatingCartBadge}
              >
                {cartUnits}
              </span>
            )}
          </button>
        );
      })()}
      <Footer />
    </div>
  );
}