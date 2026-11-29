import { apiUrl } from './apiConfig';

export type DownloadStatus =
  | 'starting'
  | 'downloading'
  | 'paused'
  | 'saving'
  | 'completed'
  | 'error'
  | 'cancelled';

export interface DownloadItem {
  id: string;
  filename: string;
  title: string;
  rawUrl: string;
  loadedBytes: number;
  totalBytes: number | null;
  status: DownloadStatus;
  supportsPauseResume: boolean;
  error?: string;
}

interface SaveFileWritable {
  write: (data: Uint8Array) => Promise<void>;
  seek?: (position: number) => Promise<void>;
  truncate?: (size: number) => Promise<void>;
  close: () => Promise<void>;
  abort: () => Promise<void>;
}

interface SaveFileHandle {
  createWritable: () => Promise<SaveFileWritable>;
}

type SaveFilePickerFn = (options?: {
  suggestedName?: string;
  types?: Array<{ description?: string; accept: Record<string, string[]> }>;
}) => Promise<SaveFileHandle>;

interface DownloadSession {
  id: string;
  filename: string;
  baseName: string;
  ext: string;
  mimeType: string;
  title: string;
  rawUrl: string;
  supportsPauseResume: boolean;
  chunks: Uint8Array[];
  loadedBytes: number;
  totalBytes: number | null;
  controller: AbortController | null;
  pauseRequested: boolean;
  cancelRequested: boolean;
  writable: SaveFileWritable | null;
}

type Listener = (items: DownloadItem[]) => void;

const downloads = new Map<string, DownloadItem>();
const sessions = new Map<string, DownloadSession>();
const listeners = new Set<Listener>();

function emit() {
  const snapshot = Array.from(downloads.values());
  for (const listener of listeners) {
    listener(snapshot);
  }
}

function updateItem(id: string, patch: Partial<DownloadItem>) {
  const current = downloads.get(id);
  if (!current) return;
  downloads.set(id, { ...current, ...patch });
  emit();
}

export function subscribeDownloads(listener: Listener): () => void {
  listeners.add(listener);
  listener(Array.from(downloads.values()));
  return () => {
    listeners.delete(listener);
  };
}

export function pauseDownload(id: string) {
  const session = sessions.get(id);
  if (!session || !session.supportsPauseResume) return;
  const item = downloads.get(id);
  if (!item || (item.status !== 'downloading' && item.status !== 'starting')) return;

  session.pauseRequested = true;
  session.controller?.abort();
}

export function resumeDownload(id: string) {
  const session = sessions.get(id);
  if (!session) return;
  const item = downloads.get(id);
  if (!item || (item.status !== 'paused' && item.status !== 'error')) return;

  session.pauseRequested = false;
  session.cancelRequested = false;
  void pumpDownload(session);
}

export function cancelDownload(id: string) {
  const session = sessions.get(id);
  if (session) {
    session.cancelRequested = true;
    session.pauseRequested = false;
    session.controller?.abort();
    if (session.writable) {
      void session.writable.abort().catch(() => {});
      session.writable = null;
    }
    session.chunks = [];
    sessions.delete(id);
  }
  const existing = downloads.get(id);
  if (
    existing &&
    (existing.status === 'starting' ||
      existing.status === 'downloading' ||
      existing.status === 'paused')
  ) {
    updateItem(id, { status: 'cancelled' });
  }
}

export function dismissDownload(id: string) {
  const session = sessions.get(id);
  if (session) {
    session.cancelRequested = true;
    session.controller?.abort();
    if (session.writable) {
      void session.writable.abort().catch(() => {});
      session.writable = null;
    }
    session.chunks = [];
    sessions.delete(id);
  }
  downloads.delete(id);
  emit();
}

export function sanitizeMediaFilename(rawTitle: string, rawUrl: string): {
  filename: string;
  baseName: string;
  ext: string;
  mimeType: string;
} {
  let pathname = '';
  try {
    pathname = new URL(rawUrl).pathname;
  } catch {
    pathname = rawUrl;
  }
  const extMatch = pathname.match(/\.(mp4|mkv|webm|m4v)$/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : 'mp4';

  const stripped = (rawTitle || 'Charma_Movies_Video').replace(/\.(mp4|mkv|webm|m4v)$/i, '');
  const baseName =
    stripped
      .replace(/[^a-zA-Z0-9._ -]/g, '')
      .trim()
      .replace(/\s+/g, '_')
      .slice(0, 80) || 'Charma_Movies_Video';

  const mimeType =
    ext === 'mkv' ? 'video/x-matroska' : ext === 'webm' ? 'video/webm' : 'video/mp4';

  return {
    filename: `${baseName}.${ext}`,
    baseName,
    ext,
    mimeType,
  };
}

function isResumableYoCinemaUrl(rawUrl: string): boolean {
  const lower = rawUrl.toLowerCase();
  return lower.includes('jeliostarrdev.qzz.io');
}

function looksLikeHtmlChunk(chunk: Uint8Array): boolean {
  const sampleLen = Math.min(chunk.byteLength, 256);
  let text = '';
  for (let i = 0; i < sampleLen; i++) {
    text += String.fromCharCode(chunk[i]);
  }
  const trimmed = text.trimStart().toLowerCase();
  return (
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<head') ||
    trimmed.startsWith('<body') ||
    trimmed.startsWith('{"error"')
  );
}

function parseTotalFromContentRange(headerVal: string | null): number | null {
  if (!headerVal) return null;
  const match = headerVal.match(/\/(\d+)$/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) && num > 0 ? num : null;
}

async function fetchMediaResponse(
  rawUrl: string,
  baseName: string,
  offsetBytes: number,
  signal: AbortSignal
): Promise<Response> {
  const proxyUrl = apiUrl(
    `/api/stream?url=${encodeURIComponent(rawUrl)}&download=1&filename=${encodeURIComponent(
      baseName
    )}`
  );

  const requestHeaders: Record<string, string> = {};
  if (offsetBytes > 0) {
    requestHeaders.Range = `bytes=${offsetBytes}-`;
  }

  const validateResponse = (res: Response): Response => {
    if (!res.ok && res.status !== 206) {
      throw new Error(`Media server responded with ${res.status}`);
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html') || contentType.includes('application/json')) {
      throw new Error('Server returned a web page instead of a video file.');
    }
    if (!res.body) {
      throw new Error('Download stream is empty.');
    }
    return res;
  };

  // Prefer direct CDN fetch when CORS allows (supports native Range requests for pause/resume)
  try {
    const directRes = await fetch(rawUrl, {
      mode: 'cors',
      headers: Object.keys(requestHeaders).length > 0 ? requestHeaders : undefined,
      signal,
    });
    return validateResponse(directRes);
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    const proxyRes = await fetch(proxyUrl, {
      headers: Object.keys(requestHeaders).length > 0 ? requestHeaders : undefined,
      signal,
    });
    return validateResponse(proxyRes);
  }
}

async function pumpDownload(session: DownloadSession): Promise<void> {
  const controller = new AbortController();
  session.controller = controller;
  const isResuming = session.loadedBytes > 0;

  updateItem(session.id, {
    status: isResuming ? 'downloading' : 'starting',
    error: undefined,
  });

  try {
    // Open native disk Save Picker only when starting fresh in top-level Chromium
    if (!isResuming && !session.writable) {
      const canUseFilePicker =
        typeof window !== 'undefined' &&
        window.self === window.top &&
        'showSaveFilePicker' in window;

      if (canUseFilePicker) {
        try {
          const picker = (window as unknown as { showSaveFilePicker: SaveFilePickerFn })
            .showSaveFilePicker;
          const handle = await picker({
            suggestedName: session.filename,
            types: [
              {
                description: 'Video file',
                accept: { [session.mimeType]: [`.${session.ext}`] },
              },
            ],
          });
          session.writable = await handle.createWritable();
        } catch (pickerErr) {
          if ((pickerErr as Error).name === 'AbortError') {
            sessions.delete(session.id);
            downloads.delete(session.id);
            emit();
            return;
          }
          session.writable = null;
        }
      }
    }

    const res = await fetchMediaResponse(
      session.rawUrl,
      session.baseName,
      session.loadedBytes,
      controller.signal
    );

    const acceptRanges = (res.headers.get('accept-ranges') || '').toLowerCase();
    if (acceptRanges.includes('bytes')) {
      session.supportsPauseResume = true;
    }

    // Handle server returning full 200 instead of 206 Partial Content on resume
    if (isResuming && res.status === 200) {
      session.chunks = [];
      session.loadedBytes = 0;
      if (session.writable) {
        if (typeof session.writable.truncate === 'function') {
          await session.writable.truncate(0);
        }
        if (typeof session.writable.seek === 'function') {
          await session.writable.seek(0);
        }
      }
    }

    let totalBytes = session.totalBytes;
    if (res.status === 206) {
      totalBytes = parseTotalFromContentRange(res.headers.get('content-range')) ?? totalBytes;
    } else {
      const headerLen = Number(res.headers.get('content-length'));
      if (Number.isFinite(headerLen) && headerLen > 0) {
        totalBytes = headerLen;
      }
    }
    session.totalBytes = totalBytes;

    updateItem(session.id, {
      status: 'downloading',
      totalBytes,
      supportsPauseResume: session.supportsPauseResume,
      loadedBytes: session.loadedBytes,
    });

    const reader = res.body!.getReader();
    let verifiedHeader = session.loadedBytes > 0;
    let lastUiTick = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      if (!verifiedHeader) {
        verifiedHeader = true;
        if (looksLikeHtmlChunk(value)) {
          throw new Error('Blocked non-video HTML response from upstream.');
        }
      }

      if (session.writable) {
        await session.writable.write(value);
      } else {
        session.chunks.push(value);
      }

      session.loadedBytes += value.byteLength;
      const now = Date.now();
      if (now - lastUiTick > 160) {
        lastUiTick = now;
        updateItem(session.id, { loadedBytes: session.loadedBytes });
      }
    }

    if (session.writable) {
      await session.writable.close();
      session.writable = null;
      updateItem(session.id, { loadedBytes: session.loadedBytes, status: 'completed' });
      sessions.delete(session.id);
      return;
    }

    updateItem(session.id, { loadedBytes: session.loadedBytes, status: 'saving' });

    const blob = new Blob(session.chunks as BlobPart[], { type: session.mimeType });
    session.chunks = [];

    if (blob.size === 0) {
      throw new Error('Downloaded file was empty.');
    }

    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = session.filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    window.setTimeout(() => {
      URL.revokeObjectURL(blobUrl);
    }, 60_000);

    updateItem(session.id, { loadedBytes: session.loadedBytes, status: 'completed' });
    sessions.delete(session.id);

    window.setTimeout(() => {
      if (downloads.get(session.id)?.status === 'completed') {
        downloads.delete(session.id);
        emit();
      }
    }, 8_000);
  } catch (err) {
    if (session.pauseRequested) {
      session.pauseRequested = false;
      updateItem(session.id, {
        status: 'paused',
        loadedBytes: session.loadedBytes,
        totalBytes: session.totalBytes,
      });
      return;
    }

    if (session.cancelRequested || (err as Error).name === 'AbortError') {
      if (session.writable) {
        await session.writable.abort().catch(() => {});
        session.writable = null;
      }
      session.chunks = [];
      sessions.delete(session.id);
      updateItem(session.id, { status: 'cancelled' });
      return;
    }

    updateItem(session.id, {
      status: 'error',
      loadedBytes: session.loadedBytes,
      error: (err as Error).message || 'Download failed.',
    });
  } finally {
    if (session.controller === controller) {
      session.controller = null;
    }
  }
}

export async function startDownload(
  rawUrl: string,
  title: string,
  options?: { resumable?: boolean }
): Promise<void> {
  if (!rawUrl) return;

  const { filename, baseName, ext, mimeType } = sanitizeMediaFilename(title, rawUrl);
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const supportsPauseResume = Boolean(options?.resumable || isResumableYoCinemaUrl(rawUrl));

  const session: DownloadSession = {
    id,
    filename,
    baseName,
    ext,
    mimeType,
    title: title || baseName,
    rawUrl,
    supportsPauseResume,
    chunks: [],
    loadedBytes: 0,
    totalBytes: null,
    controller: null,
    pauseRequested: false,
    cancelRequested: false,
    writable: null,
  };

  sessions.set(id, session);
  downloads.set(id, {
    id,
    filename,
    title: session.title,
    rawUrl,
    loadedBytes: 0,
    totalBytes: null,
    status: 'starting',
    supportsPauseResume,
  });
  emit();

  await pumpDownload(session);
}
