import 'server-only';
import { stat } from 'node:fs/promises';
import path from 'node:path';

/** The Android app published on this server (extras/docker/almova/publicar-apk.sh) */
export function apkPath(): string {
  return path.join(process.env.ALMOVA_DOWNLOAD_DIR || '/srv/download', 'almova.apk');
}

export type ApkInfo = { size: number; updated: Date };

/** Size and date of the published app, or null when none is published */
export async function apkInfo(): Promise<ApkInfo | null> {
  try {
    const info = await stat(apkPath());
    return info.isFile() && info.size > 0 ? { size: info.size, updated: info.mtime } : null;
  } catch {
    return null;
  }
}

export type Device = 'android' | 'iphone' | 'computer';

/** Which phone the page is open on, from the browser's user agent */
export function deviceOf(userAgent: string): Device {
  if (/android/i.test(userAgent)) {
    return 'android';
  }
  // iPadOS asks for desktop pages and says Macintosh, but has a touch screen; the
  // server cannot see that, so an iPad may get the computer view with both guides
  if (/iphone|ipad|ipod/i.test(userAgent)) {
    return 'iphone';
  }
  return 'computer';
}
