import type { Movie, ResolvedStreamResponse } from '../types/movie';
import { apiUrl } from './apiConfig';
import {
  appendDownloadChunk,
  clearAllDownloadChunks,
  deleteStoredChunks,
  getStoredChunkSummary,
  loadPersistedDownloadItems,
  readStoredChunks,
  sanitizeMovieForStorage,
  savePersistedDownloadItems,
  type DownloadSourceMeta,
  type PersistedDownloadRecord,
  type PersistedDownloadStatus,
} from './downloadStorage';

export type DownloadStatus = PersistedDownloadStatus;
export type { DownloadSourceMeta };

export interface DownloadItem extends PersistedDownloadRecord {
  showInToast?: boolean;
  hasPartialData?: boolean;
}

export interface StartDownloadMetadata {
  resumable?: boolean;
  subtitle?: string;
  movie?: Movie;
  sourceMeta?: DownloadSourceMeta;
}

interface DownloadSession {
  id: string;
  filename: string;
  baseName: string;
  ext: string;
  mimeType: string;
  title: string;
  rawUrl: string;
  supportsPauseResume: boolean;
  useIdb: boolean;
  memChunks: Uint8Array[];
  loadedBytes: number;
  nextSeq: number;
  totalBytes: number | null;
  controller: AbortController | null;
  pauseRequested: boolean;
  cancelRequested: boolean;
  sourceMeta?: DownloadSourceMeta;
}

type Listener = (items: DownloadItem[]) => void;

const FLUSH_BATCH_BYTES = 512 * 1024; // 512 KB per IndexedDB write
const downloads = new Map<string, DownloadItem>();
const sessions = new Map<string, DownloadSession>();
const listeners = new Set<Listener>();
let lastPersistTick = 0;

function toPersistedRecord(item: DownloadItem): PersistedDownloadRecord {
  const { showInToast: _toast, hasPartialData: _partial, ...rest } = item;
  return rest;
}

function persistHistoryNow() {
  lastPersistTick = Date.now();
  const records = Array.from(downloads.values()).map(toPersistedRecord);
  savePersistedDownloadItems(records);
}

function persistHistoryThrottled() {
  if (Date.now() - lastPersistTick >= 1100) {
    persistHistoryNow();
  }
}

function emit(persistImmediately = true) {
  const snapshot = Array.from(downloads.values());
  for (const listener of listeners) {
    listener(snapshot);
  }
  if (persistImmediately) {
    persistHistoryNow();
  } else {
    persistHistoryThrottled();
  }
}

function hydrateDownloads() {
  const persisted = loadPersistedDownloadItems();
  for (const record of persisted) {
    const wasInterrupted =
      record.status === 'starting' ||
      record.status === 'downloading' ||
      record.status === 'saving';

    const hydrated: DownloadItem = {
      ...record,
      status: wasInterrupted ? 'paused' : record.status,
      supportsPauseResume: wasInterrupted ? true : record.supportsPauseResume,
      showInToast: false,
      hasPartialData:
        (record.status === 'paused' || record.status === 'error' || wasInterrupted) &&
        record.loadedBytes > 0,
    };
    downloads.set(record.id, hydrated);
  }

  // Verify exact persisted chunk byte counts asynchronously so Resume offsets are always accurate
  if (typeof window !== 'undefined' && persisted.length > 0) {
    void (async () => {
      let changed = false;
      for (const item of downloads.values()) {
        if (item.status === 'paused' || item.status === 'error') {
          const summary = await getStoredChunkSummary(item.id);
          if (item.loadedBytes !== summary.totalBytes || item.hasPartialData !== (summary.totalBytes > 0)) {
            downloads.set(item.id, {
              ...item,
              loadedBytes: summary.totalBytes,
              hasPartialData: summary.totalBytes > 0,
            });
            changed = true;
          }
        }
      }
      if (changed) {
        emit(true);
      }
    })();
  }
}

hydrateDownloads();

function updateItem(id: string, patch: Partial<DownloadItem>, persistImmediately = true) {
  const current = downloads.get(id);
  if (!current) return;
  downloads.set(id, {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  });
  emit(persistImmediately);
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
  if (!session) return;
  const item = downloads.get(id);
  if (!item || (item.status !== 'downloading' && item.status !== 'starting')) return;

  session.pauseRequested = true;
  session.controller?.abort();
}

export function dismissToast(id: string) {
  const current = downloads.get(id);
  if (!current || !current.showInToast) return;
  downloads.set(id, { ...current, showInToast: false });
  emit(false);
}

async function resolveFreshUrlFromApi(sourceMeta?: DownloadSourceMeta): Promise<string | null> {
  if (!sourceMeta?.movieId) return null;
  try {
    const qs = new URLSearchParams({
      id: sourceMeta.movieId,
      type: sourceMeta.type,
    });
    if (sourceMeta.detailPath) qs.set('detailPath', sourceMeta.detailPath);
    if (sourceMeta.season) qs.set('season', String(sourceMeta.season));
    if (sourceMeta.episode) qs.set('episode', String(sourceMeta.episode));

    const res = await fetch(apiUrl(`/api/stream/resolve?${qs.toString()}`));
    if (!res.ok) return null;
    const data = (await res.json()) as ResolvedStreamResponse;

    if (sourceMeta.resolution && Array.isArray(data.qualities) && data.qualities.length > 0) {
      const exact = data.qualities.find((q) => q.resolution === sourceMeta.resolution);
      if (exact) return exact.downloadUrl ?? exact.url;
    }
    return data.downloadUrl ?? data.streamUrl ?? null;
  } catch {
    return null;
  }
}

export async function resumeDownload(id: string): Promise<void> {
  const item = downloads.get(id);
  if (!item) return;
  if (item.status !== 'paused' && item.status !== 'error') return;

  let session = sessions.get(id);
  const summary = await getStoredChunkSummary(id);

  if (!session) {
    session = {
      id: item.id,
      filename: item.filename,
      baseName: item.baseName,
      ext: item.ext,
      mimeType: item.mimeType,
      title: item.title,
      rawUrl: item.rawUrl,
      supportsPauseResume: true,
      useIdb: typeof indexedDB !== 'undefined',
      memChunks: [],
      loadedBytes: summary.totalBytes,
      nextSeq: summary.nextSeq,
      totalBytes: item.totalBytes,
      controller: null,
      pauseRequested: false,
      cancelRequested: false,
      sourceMeta: item.sourceMeta,
    };
    sessions.set(id, session);
  } else {
    session.pauseRequested = false;
    session.cancelRequested = false;
    if (session.useIdb && summary.totalBytes > 0) {
      session.loadedBytes = summary.totalBytes;
      session.nextSeq = summary.nextSeq;
    }
  }

  updateItem(id, { showInToast: true, error: undefined });
  await pumpDownload(session);
}

export async function restartDownload(id: string): Promise<void> {
  const item = downloads.get(id);
  if (!item) return;

  const activeSession = sessions.get(id);
  if (activeSession) {
    activeSession.cancelRequested = true;
    activeSession.controller?.abort();
    sessions.delete(id);
  }

  await deleteStoredChunks(id);

  let targetUrl = item.rawUrl;
  if (item.sourceMeta) {
    const fresh = await resolveFreshUrlFromApi(item.sourceMeta);
    if (fresh) targetUrl = fresh;
  }

  const session: DownloadSession = {
    id: item.id,
    filename: item.filename,
    baseName: item.baseName,
    ext: item.ext,
    mimeType: item.mimeType,
    title: item.title,
    rawUrl: targetUrl,
    supportsPauseResume: true,
    useIdb: typeof indexedDB !== 'undefined',
    memChunks: [],
    loadedBytes: 0,
    nextSeq: 0,
    totalBytes: item.totalBytes,
    controller: null,
    pauseRequested: false,
    cancelRequested: false,
    sourceMeta: item.sourceMeta,
  };

  sessions.set(id, session);
  updateItem(id, {
    rawUrl: targetUrl,
    loadedBytes: 0,
    status: 'starting',
    error: undefined,
    completedAt: undefined,
    hasPartialData: false,
    showInToast: true,
  });

  await pumpDownload(session);
}

export function cancelDownload(id: string) {
  const session = sessions.get(id);
  if (session) {
    session.cancelRequested = true;
    session.pauseRequested = false;
    session.controller?.abort();
    session.memChunks = [];
    sessions.delete(id);
  }
  void deleteStoredChunks(id);

  const existing = downloads.get(id);
  if (
    existing &&
    (existing.status === 'starting' ||
      existing.status === 'downloading' ||
      existing.status === 'paused' ||
      existing.status === 'saving')
  ) {
    updateItem(id, { status: 'cancelled', hasPartialData: false, showInToast: false });
  }
}

export function removeDownload(id: string) {
  const session = sessions.get(id);
  if (session) {
    session.cancelRequested = true;
    session.controller?.abort();
    session.memChunks = [];
    sessions.delete(id);
  }
  void deleteStoredChunks(id);
  downloads.delete(id);
  emit(true);
}

// Keep dismissDownload alias working smoothly: hides toast if item is completed/history, or cancels active
export function dismissDownload(id: string) {
  dismissToast(id);
}

export function clearCompletedDownloads() {
  for (const [id, item] of downloads.entries()) {
    if (item.status === 'completed' || item.status === 'cancelled') {
      void deleteStoredChunks(id);
      downloads.delete(id);
    }
  }
  emit(true);
}

export function clearAllDownloads() {
  for (const [id, session] of sessions.entries()) {
    session.cancelRequested = true;
    session.controller?.abort();
    session.memChunks = [];
    sessions.delete(id);
  }
  downloads.clear();
  void clearAllDownloadChunks();
  emit(true);
}

export function sanitizeMediaFilename(
  rawTitle: string,
  rawUrl: string
): {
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

class HttpStatusError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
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
      throw new HttpStatusError(res.status, `Media server responded with ${res.status}`);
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

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

async function pumpDownload(session: DownloadSession): Promise<void> {
  const controller = new AbortController();
  session.controller = controller;
  const isResuming = session.loadedBytes > 0;

  updateItem(session.id, {
    status: isResuming ? 'downloading' : 'starting',
    error: undefined,
    showInToast: true,
  });

  let pendingBuffer: Uint8Array[] = [];
  let pendingBytes = 0;

  const flushPendingToDb = async () => {
    if (!session.useIdb || pendingBytes === 0) return;
    const merged = concatUint8Arrays(pendingBuffer);
    pendingBuffer = [];
    pendingBytes = 0;
    try {
      await appendDownloadChunk(session.id, session.nextSeq++, merged);
    } catch {
      // Fallback to in-memory chunks if IndexedDB storage quota is exceeded
      session.useIdb = false;
      session.memChunks.push(merged);
    }
  };

  try {
    let res: Response;
    try {
      res = await fetchMediaResponse(
        session.rawUrl,
        session.baseName,
        session.loadedBytes,
        controller.signal
      );
    } catch (fetchErr) {
      const httpStatus = fetchErr instanceof HttpStatusError ? fetchErr.status : 0;
      const canReResolve =
        session.sourceMeta && (httpStatus === 401 || httpStatus === 403 || httpStatus === 404 || httpStatus === 410);
      if (canReResolve) {
        const freshUrl = await resolveFreshUrlFromApi(session.sourceMeta);
        if (freshUrl && freshUrl !== session.rawUrl) {
          session.rawUrl = freshUrl;
          updateItem(session.id, { rawUrl: freshUrl });
          res = await fetchMediaResponse(
            session.rawUrl,
            session.baseName,
            session.loadedBytes,
            controller.signal
          );
        } else {
          throw fetchErr;
        }
      } else {
        throw fetchErr;
      }
    }

    const acceptRanges = (res.headers.get('accept-ranges') || '').toLowerCase();
    if (acceptRanges.includes('bytes') || res.status === 206) {
      session.supportsPauseResume = true;
    }

    // Handle server returning full 200 instead of 206 Partial Content on resume
    if (isResuming && res.status === 200) {
      session.memChunks = [];
      session.loadedBytes = 0;
      session.nextSeq = 0;
      await deleteStoredChunks(session.id);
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
      hasPartialData: session.loadedBytes > 0,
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

      if (session.useIdb) {
        pendingBuffer.push(value);
        pendingBytes += value.byteLength;
        if (pendingBytes >= FLUSH_BATCH_BYTES) {
          await flushPendingToDb();
        }
      } else {
        session.memChunks.push(value);
      }

      session.loadedBytes += value.byteLength;
      const now = Date.now();
      if (now - lastUiTick > 180) {
        lastUiTick = now;
        updateItem(
          session.id,
          {
            loadedBytes: session.loadedBytes,
            hasPartialData: session.useIdb && session.loadedBytes > 0,
          },
          false
        );
      }
    }

    await flushPendingToDb();

    updateItem(session.id, {
      loadedBytes: session.loadedBytes,
      status: 'saving',
    });

    let allParts: Uint8Array[];
    if (session.useIdb) {
      const dbParts = await readStoredChunks(session.id);
      allParts = session.memChunks.length > 0 ? [...dbParts, ...session.memChunks] : dbParts;
    } else {
      allParts = session.memChunks;
    }

    const blob = new Blob(allParts as BlobPart[], { type: session.mimeType });
    session.memChunks = [];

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

    // Clear raw chunks from IndexedDB after file save while preserving history item
    await deleteStoredChunks(session.id);

    const finishedId = session.id;
    updateItem(finishedId, {
      loadedBytes: session.loadedBytes,
      totalBytes: session.totalBytes ?? session.loadedBytes,
      status: 'completed',
      completedAt: new Date().toISOString(),
      hasPartialData: false,
    });
    sessions.delete(finishedId);

    // Auto-dismiss floating corner toast after 6s (keeps item in Downloads screen!)
    window.setTimeout(() => {
      dismissToast(finishedId);
    }, 6_000);
  } catch (err) {
    await flushPendingToDb().catch(() => {});

    if (session.pauseRequested) {
      session.pauseRequested = false;
      updateItem(session.id, {
        status: 'paused',
        supportsPauseResume: true,
        loadedBytes: session.loadedBytes,
        totalBytes: session.totalBytes,
        hasPartialData: session.useIdb && session.loadedBytes > 0,
      });
      return;
    }

    if (session.cancelRequested || (err as Error).name === 'AbortError') {
      session.memChunks = [];
      sessions.delete(session.id);
      await deleteStoredChunks(session.id);
      updateItem(session.id, {
        status: 'cancelled',
        hasPartialData: false,
        showInToast: false,
      });
      return;
    }

    updateItem(session.id, {
      status: 'error',
      loadedBytes: session.loadedBytes,
      hasPartialData: session.useIdb && session.loadedBytes > 0,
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
  options?: StartDownloadMetadata
): Promise<void> {
  if (!rawUrl) return;

  const { filename, baseName, ext, mimeType } = sanitizeMediaFilename(title, rawUrl);
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const supportsPauseResume = Boolean(
    options?.resumable || isResumableYoCinemaUrl(rawUrl) || options?.sourceMeta
  );
  const now = new Date().toISOString();

  const session: DownloadSession = {
    id,
    filename,
    baseName,
    ext,
    mimeType,
    title: options?.movie?.title ?? (title || baseName),
    rawUrl,
    supportsPauseResume,
    useIdb: typeof indexedDB !== 'undefined',
    memChunks: [],
    loadedBytes: 0,
    nextSeq: 0,
    totalBytes: null,
    controller: null,
    pauseRequested: false,
    cancelRequested: false,
    sourceMeta: options?.sourceMeta,
  };

  sessions.set(id, session);

  // Put newest download first so Downloads screen is sorted newest-first
  const existingEntries = Array.from(downloads.entries());
  downloads.clear();
  downloads.set(id, {
    id,
    filename,
    baseName,
    ext,
    mimeType,
    title: session.title,
    subtitle: options?.subtitle,
    posterUrl: options?.movie?.posterUrl ?? null,
    rawUrl,
    loadedBytes: 0,
    totalBytes: null,
    status: 'starting',
    supportsPauseResume,
    createdAt: now,
    updatedAt: now,
    movie: sanitizeMovieForStorage(options?.movie),
    sourceMeta: options?.sourceMeta,
    showInToast: true,
    hasPartialData: false,
  });
  for (const [k, v] of existingEntries) {
    downloads.set(k, v);
  }
  emit(true);

  await pumpDownload(session);
}
