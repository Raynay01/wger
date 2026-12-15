'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

type Device = 'android' | 'iphone' | 'computer';

/** Chrome's install event, not in the DOM types yet */
type InstallPrompt = Event & { prompt: () => Promise<void> };

/**
 * "Baixar o app" for the phone the page is open on: the Android app when one
 * is published on this server, else the site installed as an app (Chrome's
 * install dialog, or the Safari steps on the iPhone). No store links: the app
 * is not in the stores yet.
 */
export function DownloadButton({ device, apk, className = '' }: { device: Device; apk: boolean; className?: string }) {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const style = `group inline-flex items-center justify-center gap-3 rounded-2xl bg-neon-500 px-6 py-4 text-base font-bold text-navy-950 shadow-[0_10px_40px_-10px_rgba(57,255,136,0.7)] transition duration-300 hover:-translate-y-0.5 hover:bg-neon-600 ${className}`;
  const arrow = (
    <svg viewBox="0 0 20 20" aria-hidden className="size-5 transition group-hover:translate-y-0.5" fill="currentColor">
      <path d="M10 3a1 1 0 0 1 1 1v8.6l2.8-2.8a1 1 0 1 1 1.4 1.4l-4.5 4.5a1 1 0 0 1-1.4 0l-4.5-4.5a1 1 0 1 1 1.4-1.4L9 12.6V4a1 1 0 0 1 1-1Z" />
    </svg>
  );

  if (device === 'android' && !apk && prompt) {
    return (
      <button type="button" className={style} onClick={() => prompt.prompt()}>
        {arrow}
        Instalar o app
      </button>
    );
  }
  const target = device === 'android' ? '/baixar#android' : device === 'iphone' ? '/baixar#iphone' : '/baixar';
  const label = device === 'android' ? 'Baixar o app' : device === 'iphone' ? 'Instalar no iPhone' : 'Baixar o app';
  return (
    <Link href={target} className={style}>
      {arrow}
      {label}
    </Link>
  );
}
