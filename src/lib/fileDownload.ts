import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { suppressNextAppLock } from './deviceSso';

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Cross-platform file downloader.
 * - On Android/iOS (Capacitor APK): saves to device Documents/SHG Reports
 *   and opens the native Share/Open sheet so the user can view, save to Downloads, or share.
 * - On Web/PWA: triggers a standard browser file download.
 */
export async function saveExportFile(
  bytes: Uint8Array,
  filename: string,
  mimeType: string,
): Promise<{ savedPath?: string; native: boolean }> {
  if (Capacitor.isNativePlatform()) {
    const base64Data = uint8ToBase64(bytes);
    const relativePath = `SHG-Reports/${filename}`;

    const writeResult = await Filesystem.writeFile({
      path: relativePath,
      data: base64Data,
      directory: Directory.Documents,
      recursive: true,
    });

    try {
      suppressNextAppLock(60_000);
      await Share.share({
        title: filename,
        url: writeResult.uri,
        dialogTitle: filename,
      });
    } catch {
      // User dismissed share sheet — file is still saved in Documents/SHG-Reports
    } finally {
      suppressNextAppLock(1_500);
    }

    return { savedPath: `Documents/${relativePath}`, native: true };
  }

  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { native: false };
}

