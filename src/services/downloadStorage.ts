import type { MediaType, Movie } from '../types/movie';

export type PersistedDownloadStatus =
  | 'starting'
  | 'downloading'
  | 'paused'
  | 'saving'
  | 'completed'
  | 'error'
  | 'cancelled';

export interface DownloadSourceMeta {
  movieId: string;
  type: MediaType;
  detailPath?: string;
  season?: number;
  episode?: number;
  resolution?: number;
}

export interface PersistedDownloadRecord {
  id: string;
  filename: string;
  baseName: string;
  ext: string;
  mimeType: string;
  title: string;
  subtitle?: string;
  posterUrl?: string | null;
  rawUrl: string;
  loadedBytes: number;
  totalBytes: number | null;
  status: PersistedDownloadStatus;
  supportsPauseResume: boolean;
  error?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  movie?: Movie;
  sourceMeta?: DownloadSourceMeta;
}

interface StoredChunkRow {
  key: string;
  downloadId: string;
  seq: number;
  buffer: ArrayBuffer;
}

const HISTORY_STORAGE_KEY = 'charma_movies_download_history_v1';
const MAX_DOWNLOAD_HISTORY = 50;
const DB_NAME = 'charma_downloads_db_v1';
const DB_VERSION = 1;
const STORE_NAME = 'chunks';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDownloadDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        store.createIndex('byDownloadId', 'downloadId', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open download database'));
    };
  });

  return dbPromise;
}

function makeChunkKey(downloadId: string, seq: number): string {
  return `${downloadId}::${String(seq).padStart(10, '0')}`;
}

export function sanitizeMovieForStorage(movie?: Movie): Movie | undefined {
  if (!movie) return undefined;
  return {
    ...movie,
    episodes: undefined,
    similarMovies: undefined,
  };
}

export function loadPersistedDownloadItems(): PersistedDownloadRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PersistedDownloadRecord[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => Boolean(item?.id && item?.filename && item?.rawUrl));
  } catch {
    return [];
  }
}

export function savePersistedDownloadItems(items: PersistedDownloadRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = items.slice(0, MAX_DOWNLOAD_HISTORY);
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore localStorage quota failures
  }
}

export async function appendDownloadChunk(
  downloadId: string,
  seq: number,
  bytes: Uint8Array
): Promise<void> {
  if (bytes.byteLength === 0) return;
  const db = await openDownloadDb();
  const buffer = bytes.slice().buffer;
  const row: StoredChunkRow = {
    key: makeChunkKey(downloadId, seq),
    downloadId,
    seq,
    buffer,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(row);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Chunk write failed'));
  });
}

export async function getStoredChunkSummary(
  downloadId: string
): Promise<{ totalBytes: number; nextSeq: number }> {
  try {
    const db = await openDownloadDb();
    return await new Promise<{ totalBytes: number; nextSeq: number }>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const index = tx.objectStore(STORE_NAME).index('byDownloadId');
      const req = index.getAll(downloadId);
      req.onsuccess = () => {
        const rows = (req.result as StoredChunkRow[] | undefined) ?? [];
        let totalBytes = 0;
        let maxSeq = -1;
        for (const row of rows) {
          totalBytes += row.buffer?.byteLength ?? 0;
          if (typeof row.seq === 'number' && row.seq > maxSeq) {
            maxSeq = row.seq;
          }
        }
        resolve({ totalBytes, nextSeq: maxSeq + 1 });
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to inspect stored chunks'));
    });
  } catch {
    return { totalBytes: 0, nextSeq: 0 };
  }
}

export async function readStoredChunks(downloadId: string): Promise<Uint8Array[]> {
  const db = await openDownloadDb();
  return await new Promise<Uint8Array[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const index = tx.objectStore(STORE_NAME).index('byDownloadId');
    const req = index.getAll(downloadId);
    req.onsuccess = () => {
      const rows = ((req.result as StoredChunkRow[] | undefined) ?? []).sort(
        (a, b) => a.seq - b.seq
      );
      resolve(rows.map((r) => new Uint8Array(r.buffer)));
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read stored chunks'));
  });
}

export async function deleteStoredChunks(downloadId: string): Promise<void> {
  try {
    const db = await openDownloadDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const index = store.index('byDownloadId');
      const cursorReq = index.openKeyCursor(downloadId);
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          store.delete(cursor.primaryKey);
          cursor.continue();
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete stored chunks'));
    });
  } catch {
    // Non-fatal cleanup
  }
}

export async function clearAllDownloadChunks(): Promise<void> {
  try {
    const db = await openDownloadDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to clear download chunks'));
    });
  } catch {
    // Non-fatal cleanup
  }
}
