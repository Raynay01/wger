'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { inputClass } from './ui';

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };

function nativeDetector(): Detector | null {
  const BarcodeDetector = (window as any).BarcodeDetector;
  return BarcodeDetector ? new BarcodeDetector({ formats: FORMATS }) : null;
}

/**
 * Reads a product barcode with the phone camera; the code can also be typed
 */
export function BarcodeScanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [cameraError, setCameraError] = useState('');
  const [typed, setTyped] = useState('');

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stop = () => {};
    let done = false;
    const found = (value: string) => {
      const code = value.replace(/\D/g, '');
      if (!done && code.length >= 8 && code.length <= 14) {
        done = true;
        onCode(code);
      }
    };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Este navegador não deixa usar a câmera aqui. Digite o código.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      } catch {
        setCameraError('Não consegui abrir a câmera. Libere o acesso nas permissões do navegador ou digite o código.');
        return;
      }
      const element = video.current;
      if (!element || done) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }

      const detector = nativeDetector();
      if (detector) {
        element.srcObject = stream;
        await element.play().catch(() => {});
        const timer = setInterval(async () => {
          const codes = await detector.detect(element).catch(() => []);
          if (codes[0]) {
            found(codes[0].rawValue);
          }
        }, 300);
        stop = () => clearInterval(timer);
        return;
      }

      // iPhone and other browsers without BarcodeDetector
      const { BrowserMultiFormatReader } = await import('@zxing/browser');
      const controls = await new BrowserMultiFormatReader().decodeFromStream(stream, element, result => {
        if (result) {
          found(result.getText());
        }
      });
      stop = () => controls.stop();
    })();

    return () => {
      done = true;
      stop();
      stream?.getTracks().forEach(track => track.stop());
    };
  }, [onCode]);

  const code = typed.replace(/\D/g, '');
  const submit = () => {
    if (code.length >= 8 && code.length <= 14) {
      onCode(code);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ler código de barras"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 sm:items-center"
    >
      <div className="flex w-full max-w-md flex-col gap-3 rounded-2xl bg-white p-4">
        <div className="flex items-center justify-between">
          <p className="font-semibold text-navy-900">Ler código de barras</p>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-sm text-gray-600 hover:bg-navy-100">
            Fechar
          </button>
        </div>
        {cameraError ? (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{cameraError}</p>
        ) : (
          <div className="relative overflow-hidden rounded-xl bg-black">
            <video ref={video} muted playsInline className="aspect-[4/3] w-full object-cover" />
            <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-neon-500/80" />
            <p className="absolute inset-x-0 bottom-2 text-center text-xs text-white">Aponte para o código de barras da embalagem</p>
          </div>
        )}
        {/* Not a form: the scanner sits inside the food forms */}
        <div className="flex gap-2">
          <input
            value={typed}
            onChange={e => setTyped(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                submit();
              }
            }}
            inputMode="numeric"
            placeholder="Ou digite o código (8 a 14 números)"
            aria-label="Código de barras"
            className={`${inputClass} flex-1`}
          />
          <button
            type="button"
            onClick={submit}
            disabled={code.length < 8 || code.length > 14}
            className="rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white disabled:opacity-40"
          >
            Buscar
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
