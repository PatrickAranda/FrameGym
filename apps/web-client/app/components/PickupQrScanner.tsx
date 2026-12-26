'use client';

import { API_BASE_URL } from '@/lib/api-config';
import { useState, useRef } from 'react';
import { FiCamera, FiCheckCircle, FiSearch, FiPackage, FiXCircle } from 'react-icons/fi';
import styles from './PickupQrScanner.module.css';
import { apiFetch } from '@/lib/api-fetch';

const API_URL = `${API_BASE_URL}/tienda`;

export default function PickupQrScanner() {
  const [codeInput, setCodeInput] = useState('');
  const [orderFound, setOrderFound] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scanIntervalRef = useRef<any>(null);

  const verifyCode = async (codeToVerify: string) => {
    if (!codeToVerify.trim()) return;
    setLoading(true);
    setErrorMsg('');
    setOrderFound(null);

    try {
      const res = await apiFetch(`${API_URL}/orders/verify-qr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: codeToVerify.trim() }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Código QR no encontrado');
      }

      const data = await res.json();
      setOrderFound(data);
      stopCamera();
    } catch (error: any) {
      setErrorMsg(error.message || 'No se encontró ningún pedido con ese código.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmDelivery = async () => {
    if (!orderFound) return;
    setLoading(true);
    try {
      const res = await apiFetch(`${API_URL}/orders/${orderFound.id}/pickup`, {
        method: 'PATCH',
      });
      if (res.ok) {
        setOrderFound({ ...orderFound, pickupStatus: 'retirado' });
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const startCamera = async () => {
    setErrorMsg('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
      }, 100);

      // Si el navegador soporta BarcodeDetector nativo, escanea en vivo
      if ('BarcodeDetector' in window) {
        const detector = new (window as any).BarcodeDetector({ formats: ['qr_code'] });
        scanIntervalRef.current = setInterval(async () => {
          if (videoRef.current && videoRef.current.readyState === 4) {
            const barcodes = await detector.detect(videoRef.current);
            if (barcodes.length > 0) {
              const rawValue = barcodes[0].rawValue;
              setCodeInput(rawValue);
              verifyCode(rawValue);
            }
          }
        }, 500);
      }
    } catch (err) {
      setErrorMsg('No se pudo acceder a la cámara. Puedes usar un lector QR USB o ingresar el código manualmente.');
    }
  };

  const stopCamera = () => {
    if (scanIntervalRef.current) clearInterval(scanIntervalRef.current);
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(t => t.stop());
    }
    setCameraActive(false);
  };

  const delivered = orderFound?.pickupStatus === 'retirado';

  return (
    <div className={styles.card}>
      <div className={styles.head}>
        <div className={styles.headText}>
          <h2 className={styles.title}>
            <FiPackage className={styles.titleIcon} /> Validador y Escáner QR — Punto de Retiro
          </h2>
          <p className={styles.subtitle}>
            Escanea el código QR del cliente con la cámara o lector para validar y entregar su compra en sucursal.
          </p>
        </div>

        {!cameraActive ? (
          <button type="button" onClick={startCamera} className={`${styles.btn} ${styles.btnCamera}`}>
            <FiCamera size={18} /> Activar Cámara Escáner QR
          </button>
        ) : (
          <button type="button" onClick={stopCamera} className={`${styles.btn} ${styles.btnStop}`}>
            <FiXCircle size={18} /> Detener Cámara
          </button>
        )}
      </div>

      {/* Vista de Cámara en Vivo */}
      {cameraActive && (
        <div className={styles.cameraBox}>
          <video ref={videoRef} className={styles.video} muted playsInline />
          <p className={styles.cameraHint}>Apunta el código QR del cliente frente a la cámara...</p>
        </div>
      )}

      {/* Buscador por Lector Láser o Código Manual */}
      <form
        onSubmit={e => {
          e.preventDefault();
          verifyCode(codeInput);
        }}
        className={styles.searchForm}
      >
        <input
          type="text"
          value={codeInput}
          onChange={e => setCodeInput(e.target.value)}
          placeholder="Escanea con lector QR o ingresa el código (ej: FG-PICKUP-... o Folio)"
          className={styles.input}
        />
        <button type="submit" disabled={loading} className={`${styles.btn} ${styles.btnGold}`}>
          <FiSearch /> {loading ? 'Verificando...' : 'Validar QR'}
        </button>
      </form>

      {errorMsg && <div className={styles.error}>{errorMsg}</div>}

      {/* Resultado de la Orden Escaneada */}
      {orderFound && (
        <div className={styles.result}>
          <div className={styles.resultHead}>
            <div className={styles.resultInfo}>
              <span className={styles.folio}>
                Folio Nº {orderFound.invoiceFolio} • Código: {orderFound.pickupCode || ' Compra Directa'}
              </span>
              <h3 className={styles.customer}>
                Cliente: {orderFound.customerName || orderFound.customerEmail} ({orderFound.customerRut || 'Sin RUT'})
              </h3>
              {orderFound.pickupBranch && (
                <p className={styles.branch}>
                  Punto de Retiro Asignado: {orderFound.pickupBranch.Nombre} ({orderFound.pickupBranch.Comuna})
                </p>
              )}
            </div>

            <span className={`${styles.status} ${delivered ? styles.statusDone : styles.statusPending}`}>
              {delivered ? 'Entregado en Sucursal' : 'Pendiente de Retiro'}
            </span>
          </div>

          <div className={styles.items}>
            <strong className={styles.itemsLabel}>Productos a entregar:</strong>
            <ul className={styles.itemsList}>
              {orderFound.items?.map((it: any, i: number) => (
                <li key={i}>
                  {it.quantity}x {it.name} — ${Number(it.lineTotal).toLocaleString('es-CL')}
                </li>
              ))}
            </ul>
          </div>

          <div className={styles.resultFoot}>
            <strong className={styles.total}>
              Total Pagado: ${Number(orderFound.totalAmount).toLocaleString('es-CL')}
            </strong>

            {!delivered && (
              <button
                type="button"
                onClick={handleConfirmDelivery}
                disabled={loading}
                className={`${styles.btn} ${styles.btnConfirm}`}
              >
                <FiCheckCircle size={18} /> Confirmar Entrega de Productos
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
