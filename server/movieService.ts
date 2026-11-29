import type {
  CatalogResponse,
  CatalogSections,
  DubOption,
  EpisodeItem,
  MediaType,
  MediaTypeFilter,
  Movie,
  MovieDetailResponse,
  MovieSearchResponse,
  ResolvedStreamResponse,
  SeasonEpisodesResponse,
  StreamQualityOption,
  SubtitleTrack,
  VjStreamOption,
} from '../src/types/movie.ts';

const UPSTREAM_BASE = 'https://netflux.ai.studio';
const YOCINEMA_BASE = 'https://api.yocinema.cc.cd/api/v1';
const AXIS_BASE = 'https://axis.yocinema.dpdns.org';

const CATALOG_TTL_MS = 10 * 60 * 1000;
const DETAIL_TTL_MS = 15 * 60 * 1000;
const STREAM_TTL_MS = 60 * 1000; // 60 seconds per Axis/YoCinema guidance
const SEARCH_TTL_MS = 5 * 60 * 1000;
const IMAGE_REDIRECT_TTL_MS = 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 9500;

interface CachedEntry<T> {
  data: T;
  fetchedAt: number;
}

let catalogCache: CachedEntry<CatalogResponse> | null = null;
let inflightCatalog: Promise<CatalogResponse> | null = null;
let backgroundSweepStarted = false;

const detailsCache = new Map<string, CachedEntry<MovieDetailResponse>>();
const seasonCache = new Map<string, CachedEntry<SeasonEpisodesResponse>>();
const searchCache = new Map<string, CachedEntry<MovieSearchResponse>>();
const streamCache = new Map<string, CachedEntry<ResolvedStreamResponse>>();
const imageRedirectCache = new Map<string, CachedEntry<string>>();
const axisSeasonsCache = new Map<string, CachedEntry<Array<{ season: number; maxEp: number }>>>();

const allowedStreamHosts = new Set<string>([
  'munotek-vault.b-cdn.net',
  'harvetz.b-cdn.net',
  'munotech.b-cdn.net',
  'munotech2.b-cdn.net',
  'munotech3.b-cdn.net',
  'lunoluno.b-cdn.net',
  'yuti.b-cdn.net',
  'nkuba.b-cdn.net',
  'b-cdn.net',
  'cdn.jeliostarrdev.qzz.io',
  'stream.yocinema.dpdns.org',
  'edge.jeliostarrdev.qzz.io',
  'api.yocinema.cc.cd',
  'axis.yocinema.dpdns.org',
]);

function getYoCinemaApiKey(): string {
  return (process.env.YOCINEMA_API_KEY || '').trim();
}

function registerAllowedStreamHost(rawUrl?: string | null) {
  if (!rawUrl) return;
  try {
    const parsed = new URL(rawUrl);
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      !isPrivateOrLocalHostname(parsed.hostname)
    ) {
      allowedStreamHosts.add(parsed.hostname.toLowerCase());
    }
  } catch {
    // Ignore malformed URLs
  }
}

export function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  const ipv4Match = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

export function validateStreamUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (isPrivateOrLocalHostname(hostname)) {
      return null;
    }
    const isAllowed =
      allowedStreamHosts.has(hostname) ||
      Array.from(allowedStreamHosts).some(
        (allowed) => hostname === allowed || hostname.endsWith(`.${allowed}`)
      );
    return isAllowed ? parsed : null;
  } catch {
    return null;
  }
}

export function validateSubtitleUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (isPrivateOrLocalHostname(parsed.hostname)) {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host.endsWith('jeliostarrdev.qzz.io') ||
      host.endsWith('yocinema.dpdns.org') ||
      host.endsWith('yocinema.cc.cd') ||
      allowedStreamHosts.has(host)
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function safeImageUrl(rawUrl?: unknown): string | null {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      !isPrivateOrLocalHostname(parsed.hostname)
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function safeStreamUrl(rawUrl?: unknown): string | null {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      !isPrivateOrLocalHostname(parsed.hostname)
    ) {
      registerAllowedStreamHost(parsed.toString());
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function parseYear(rawDate: unknown, fallbackYear?: unknown): number | null {
  if (typeof fallbackYear === 'number' && Number.isFinite(fallbackYear) && fallbackYear > 1900) {
    return Math.floor(fallbackYear);
  }
  if (typeof rawDate === 'string' && rawDate.trim()) {
    const match = rawDate.match(/^(\d{4})/);
    if (match) {
      const y = Number(match[1]);
      if (y > 1900 && y < 2100) return y;
    }
  }
  return null;
}

function parseGenres(rawGenre: unknown): string[] {
  if (Array.isArray(rawGenre)) {
    return rawGenre
      .filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
      .map((g) => g.trim());
  }
  if (typeof rawGenre === 'string' && rawGenre.trim()) {
    return rawGenre
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function formatDurationMinutes(rawDuration: unknown): string {
  const num = Number(rawDuration);
  if (!Number.isFinite(num) || num <= 0) return 'Feature Film';
  const mins = num > 360 ? Math.round(num / 60) : Math.round(num);
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  return `${mins}m`;
}

export function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(the|a|an|season|part|vol)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractEpisodeNumber(raw: Record<string, unknown>, idx: number): number {
  const candidates = [raw.episodeNumber, raw.episode_number, raw.episode, raw.number];
  for (const val of candidates) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) return Math.floor(num);
  }
  const titleStr = typeof raw.title === 'string' ? raw.title : '';
  const titleMatch = titleStr.match(/(?:episode|ep\.?|e)\s*0*(\d+)/i);
  if (titleMatch) {
    const num = Number(titleMatch[1]);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return idx + 1;
}

function normalizeEpisode(raw: Record<string, unknown>, idx: number): EpisodeItem {
  const videoUrl = safeStreamUrl(raw.videoUrl ?? raw.streamUrl) ?? '';
  const downloadUrl = safeStreamUrl(raw.downloadUrl) ?? undefined;
  const seasonNum = Number(raw.seasonNumber ?? raw.season_number ?? raw.season);
  const seasonNumber = Number.isFinite(seasonNum) && seasonNum > 0 ? Math.floor(seasonNum) : 1;
  const episodeNumber = extractEpisodeNumber(raw, idx);
  const rawTitle = typeof raw.title === 'string' ? raw.title.trim() : '';

  const rawDuration = Number(raw.duration);
  const durationStr =
    typeof raw.duration === 'string' && raw.duration.trim()
      ? raw.duration.trim()
      : Number.isFinite(rawDuration) && rawDuration > 0
      ? `${rawDuration > 360 ? Math.round(rawDuration / 60) : Math.round(rawDuration)}m`
      : '45m';

  return {
    id:
      typeof raw.id === 'string' && raw.id
        ? raw.id
        : typeof raw._id === 'string' && raw._id
        ? raw._id
        : `s${seasonNumber}-ep-${episodeNumber}`,
    seasonNumber,
    episodeNumber,
    title: rawTitle || `Episode ${episodeNumber}`,
    duration: durationStr,
    durationSeconds: typeof raw.durationSeconds === 'number' ? raw.durationSeconds : undefined,
    synopsis: typeof raw.synopsis === 'string' ? raw.synopsis : '',
    thumbnail: safeImageUrl(raw.thumbnail ?? raw.still) ?? '',
    videoUrl,
    downloadUrl,
    vjName: typeof raw.vjName === 'string' ? raw.vjName : undefined,
  };
}

function normalizeMovie(raw: Record<string, unknown>): Movie {
  const type: MediaType = raw.type === 'series' ? 'series' : 'movie';
  const rawStreams = Array.isArray(raw.vjStreams) ? raw.vjStreams : [];
  const vjStreams: VjStreamOption[] = [];
  for (const entry of rawStreams) {
    const streamObj = entry as Record<string, unknown>;
    const streamUrl = safeStreamUrl(streamObj.videoUrl);
    if (!streamUrl) continue;
    const option: VjStreamOption = {
      id: String(streamObj.id ?? ''),
      vjName:
        typeof streamObj.vjName === 'string' && streamObj.vjName
          ? streamObj.vjName
          : 'Original',
      videoUrl: streamUrl,
    };
    if (typeof streamObj.munoId === 'number') option.munoId = streamObj.munoId;
    if (typeof streamObj.seriesCode === 'string') option.seriesCode = streamObj.seriesCode;
    vjStreams.push(option);
  }

  const primaryVideoUrl = safeStreamUrl(raw.videoUrl) ?? vjStreams[0]?.videoUrl ?? null;

  const rawEpisodes = Array.isArray(raw.episodes) ? raw.episodes : undefined;
  const episodes = rawEpisodes
    ? rawEpisodes
        .map((ep, idx) => normalizeEpisode(ep as Record<string, unknown>, idx))
        .sort((a, b) => a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber)
    : undefined;

  const rawSimilar = Array.isArray(raw.similarMovies) ? raw.similarMovies : undefined;
  const similarMovies = rawSimilar
    ? rawSimilar.map((sim) => normalizeMovie(sim as Record<string, unknown>))
    : undefined;

  const yearNum = typeof raw.year === 'number' && Number.isFinite(raw.year) ? raw.year : null;

  return {
    id: String(raw.id ?? ''),
    tmdbId: typeof raw.tmdbId === 'number' ? raw.tmdbId : undefined,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Untitled Release',
    type,
    year: yearNum,
    ageRating: typeof raw.ageRating === 'string' && raw.ageRating ? raw.ageRating : '13+',
    quality: typeof raw.quality === 'string' && raw.quality ? raw.quality : 'HD',
    durationOrSeasons:
      typeof raw.durationOrSeasons === 'string' && raw.durationOrSeasons
        ? raw.durationOrSeasons
        : type === 'series'
          ? 'Series'
          : 'Feature Film',
    genres: Array.isArray(raw.genres)
      ? raw.genres.filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
      : [],
    synopsis:
      typeof raw.synopsis === 'string' && raw.synopsis.trim()
        ? raw.synopsis.trim()
        : 'Synopsis available when viewing release notes.',
    tagline: typeof raw.tagline === 'string' && raw.tagline.trim() ? raw.tagline.trim() : undefined,
    matchScore: typeof raw.matchScore === 'number' ? raw.matchScore : 80,
    posterUrl: safeImageUrl(raw.posterUrl),
    backdropUrl: safeImageUrl(raw.backdropUrl),
    cast: Array.isArray(raw.cast)
      ? raw.cast.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
      : [],
    director: typeof raw.director === 'string' && raw.director.trim() ? raw.director.trim() : undefined,
    trailerKey:
      typeof raw.trailerKey === 'string' && raw.trailerKey.trim() ? raw.trailerKey.trim() : null,
    trailerUrl: safeImageUrl(raw.trailerUrl),
    isOriginal: Boolean(raw.isOriginal),
    isTrending: Boolean(raw.isTrending),
    releaseDate: typeof raw.releaseDate === 'string' ? raw.releaseDate : '',
    videoUrl: primaryVideoUrl,
    downloadUrl: primaryVideoUrl,
    vjName: typeof raw.vjName === 'string' && raw.vjName.trim() ? raw.vjName.trim() : null,
    munoId: typeof raw.munoId === 'number' ? raw.munoId : undefined,
    seriesCode: typeof raw.seriesCode === 'string' ? raw.seriesCode : undefined,
    vjStreams,
    seasonsCount: typeof raw.seasonsCount === 'number' ? raw.seasonsCount : undefined,
    episodes,
    similarMovies,
    sourceKind: 'amd1',
    serverLabel: 'AMD SERVER 1',
    isTranslated: true,
    isNigerian: false,
    hasPlayableStream: Boolean(primaryVideoUrl || type === 'series'),
  };
}

async function fetchUpstreamJson<T>(pathAndQuery: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${UPSTREAM_BASE}${pathAndQuery}`, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Charma-Movies/1.0',
        },
      });
      if (!response.ok) {
        throw new Error(`Upstream HTTP ${response.status}`);
      }
      return (await response.json()) as T;
    } catch (err) {
      lastError = err;
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Upstream request failed');
}

async function fetchYoCinemaJson<T>(pathAndQuery: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<T> {
  const apiKey = getYoCinemaApiKey();
  if (!apiKey) {
    throw new Error('YOCINEMA_API_KEY missing');
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${YOCINEMA_BASE}${pathAndQuery}`, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'X-API-Key': apiKey,
        },
      });
      const json = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        data?: T;
        error?: string;
      };
      if (!response.ok || json.success === false) {
        throw new Error(json.error || `YoCinema HTTP ${response.status}`);
      }
      if (json.data === undefined) {
        throw new Error('YoCinema response missing data envelope');
      }
      return json.data;
    } catch (err) {
      lastError = err;
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('YoCinema request failed');
}

async function fetchAxisJson<T>(
  pathAndQuery: string,
  timeoutMs = FETCH_TIMEOUT_MS,
  maxAttempts = 3
): Promise<T> {
  const apiKey = getYoCinemaApiKey();
  if (!apiKey) {
    throw new Error('YOCINEMA_API_KEY missing');
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${AXIS_BASE}${pathAndQuery}`, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'X-API-Key': apiKey,
        },
      });
      const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) {
        const msg =
          (typeof body.error === 'string' && body.error) ||
          (typeof body.message === 'string' && body.message) ||
          `Axis HTTP ${response.status}`;
        const err = new Error(msg) as Error & { status?: number };
        err.status = response.status;
        throw err;
      }
      return body as T;
    } catch (err) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      const msg = err instanceof Error ? err.message : '';
      const isTransient =
        !status ||
        status >= 500 ||
        status === 429 ||
        /verification|unreachable|timeout|network/i.test(msg);
      if (attempt + 1 < maxAttempts && isTransient) {
        await new Promise((resolve) => setTimeout(resolve, attempt === 0 ? 350 : 950));
        continue;
      }
      break;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Axis request failed');
}

async function resolveYoCinemaRedirectUrl(rawUrl: string, timeoutMs = 4500): Promise<string | null> {
  const safeInput = safeStreamUrl(rawUrl) ?? safeImageUrl(rawUrl);
  if (!safeInput) return null;

  const cached = imageRedirectCache.get(safeInput);
  if (cached && Date.now() - cached.fetchedAt < IMAGE_REDIRECT_TTL_MS) {
    return cached.data;
  }

  const apiKey = getYoCinemaApiKey();
  if (!apiKey) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(safeInput, {
      method: 'GET',
      headers: { 'X-API-Key': apiKey },
      redirect: 'manual',
      signal: controller.signal,
    });
    const location = res.headers.get('location');
    if (res.body) {
      res.body.cancel().catch(() => {});
    }
    if (location) {
      const resolved = safeStreamUrl(location) ?? safeImageUrl(location);
      if (resolved) {
        if (safeInput.includes('/cover') || safeInput.includes('/hero') || safeInput.includes('/still')) {
          imageRedirectCache.set(safeInput, { data: resolved, fetchedAt: Date.now() });
        }
        return resolved;
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function resolveYoCinemaImageById(
  rawId: string,
  kind: 'cover' | 'hero'
): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(rawId)) return null;
  const endpoint = `${YOCINEMA_BASE}/movies/${encodeURIComponent(rawId)}/${kind}`;
  const resolved = await resolveYoCinemaRedirectUrl(endpoint, 7000);
  if (resolved || kind === 'cover') return resolved;
  // Fall back to cover if hero banner is unavailable
  return resolveYoCinemaRedirectUrl(
    `${YOCINEMA_BASE}/movies/${encodeURIComponent(rawId)}/cover`,
    7000
  );
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await fn(items[current]);
    }
  }
  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

function normalizeYoCinemaItem(
  raw: Record<string, unknown>,
  resolvedCover?: string | null,
  resolvedHero?: string | null
): Movie {
  const rawId = String(raw._id ?? raw.id ?? '');
  const type: MediaType = raw.type === 'series' ? 'series' : 'movie';
  const genres = parseGenres(raw.genre);
  const year = parseYear(raw.releaseDate);
  const vjName = typeof raw.vjName === 'string' && raw.vjName.trim() ? raw.vjName.trim() : null;

  const rawCast = Array.isArray(raw.cast) ? raw.cast : [];
  const cast = rawCast
    .map((c) => {
      if (typeof c === 'string') return c;
      if (c && typeof c === 'object') return String((c as Record<string, unknown>).name ?? '');
      return '';
    })
    .filter(Boolean);

  const crewObj =
    raw.crew && typeof raw.crew === 'object' ? (raw.crew as Record<string, unknown>) : undefined;
  const directors = Array.isArray(crewObj?.directors) ? crewObj.directors : [];
  const director =
    directors.length > 0 && typeof directors[0] === 'object'
      ? String((directors[0] as Record<string, unknown>).name ?? '')
      : undefined;

  const rawRating = Number(raw.imdbRating);
  const matchScore =
    Number.isFinite(rawRating) && rawRating > 0 ? Math.min(99, Math.round(rawRating * 10)) : 82;

  const poster = resolvedCover ?? null;
  const backdrop = resolvedHero ?? poster;

  const rawEpisodes = Array.isArray(raw.episodes) ? raw.episodes : undefined;
  const episodes = rawEpisodes
    ? rawEpisodes
        .map((ep, idx) => normalizeEpisode(ep as Record<string, unknown>, idx))
        .sort((a, b) => a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber)
    : undefined;

  const maxSeason = episodes?.reduce((acc, ep) => Math.max(acc, ep.seasonNumber), 1);

  return {
    id: `yc_${rawId}`,
    rawId,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Untitled Release',
    type,
    year,
    ageRating: '13+',
    quality: 'HD',
    durationOrSeasons:
      type === 'series'
        ? maxSeason && maxSeason > 1
          ? `${maxSeason} Seasons`
          : 'Series'
        : formatDurationMinutes(raw.duration),
    genres,
    synopsis:
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim()
        : 'Luganda translated release available on AMD Server 2.',
    matchScore,
    posterUrl: poster,
    backdropUrl: backdrop,
    cast,
    director: director || undefined,
    trailerKey: null,
    trailerUrl: safeImageUrl(raw.trailerUrl),
    isOriginal: false,
    isTrending: false,
    releaseDate: typeof raw.releaseDate === 'string' ? raw.releaseDate : '',
    videoUrl: null,
    downloadUrl: null,
    vjName,
    vjStreams: [],
    seasonsCount: type === 'series' ? maxSeason ?? 1 : undefined,
    episodes,
    sourceKind: 'amd2',
    serverLabel: 'AMD SERVER 2',
    isTranslated: true,
    isNigerian: false,
    country: typeof raw.country === 'string' ? raw.country : undefined,
    hasPlayableStream: true,
  };
}

function isAxisPlayable(raw: Record<string, unknown>): boolean {
  const t = raw.type;
  const isMedia = t === 'movie' || t === 'tv' || t === 'series' || raw.subjectType === 1 || raw.subjectType === 2;
  return isMedia && raw.hasResource !== false;
}

function isAxisNigerianCountry(raw: Record<string, unknown>): boolean {
  const c = String(raw.country ?? raw.countryName ?? '').trim().toLowerCase();
  return c === 'nigeria';
}

function normalizeAxisSubject(raw: Record<string, unknown>): Movie {
  const detailPath = String(raw.detailPath ?? '');
  const type: MediaType =
    raw.type === 'tv' || raw.type === 'series' || raw.subjectType === 2 ? 'series' : 'movie';
  const genres = parseGenres(raw.genre);
  const year = parseYear(raw.releaseDate);
  const country = String(raw.country ?? raw.countryName ?? '').trim();
  const nigerian = country.toLowerCase() === 'nigeria';

  const rawRating = Number(raw.imdbRating ?? raw.imdbRatingValue);
  const matchScore =
    Number.isFinite(rawRating) && rawRating > 0 ? Math.min(99, Math.round(rawRating * 10)) : 78;

  const trailerObj =
    raw.trailer && typeof raw.trailer === 'object'
      ? (raw.trailer as Record<string, unknown>)
      : undefined;

  const rawCast = Array.isArray(raw.cast) ? raw.cast : [];
  const cast: string[] = [];
  let director: string | undefined;
  for (const entry of rawCast) {
    if (typeof entry === 'string' && entry.trim()) {
      cast.push(entry.trim());
    } else if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      const name = typeof obj.name === 'string' ? obj.name.trim() : '';
      const role = typeof obj.role === 'string' ? obj.role.toLowerCase() : '';
      if (!name) continue;
      if (role === 'director' && !director) {
        director = name;
      } else {
        cast.push(name);
      }
    }
  }

  const rawDubs = Array.isArray(raw.dubs) ? raw.dubs : [];
  const dubs: DubOption[] = rawDubs
    .filter((d) => d && typeof d === 'object' && Number((d as Record<string, unknown>).type) === 0)
    .map((d) => {
      const obj = d as Record<string, unknown>;
      return {
        lanName: String(obj.lanName ?? obj.lanCode ?? 'Audio'),
        lanCode: String(obj.lanCode ?? ''),
        detailPath: String(obj.detailPath ?? ''),
      };
    })
    .filter((d) => d.detailPath.length > 0);

  const poster = safeImageUrl(raw.cover);
  const backdrop = safeImageUrl(raw.bannerImage ?? trailerObj?.cover ?? raw.cover);

  return {
    id: `ax_${detailPath}`,
    detailPath,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Untitled Release',
    type,
    year,
    ageRating: '13+',
    quality: 'HD',
    durationOrSeasons:
      typeof raw.durationText === 'string' && raw.durationText.trim()
        ? raw.durationText.trim()
        : type === 'series'
          ? 'Series'
          : formatDurationMinutes(raw.duration),
    genres: nigerian && !genres.some((g) => g.toLowerCase().includes('nollywood'))
      ? ['Nollywood', ...genres]
      : genres,
    synopsis:
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim()
        : nigerian
          ? 'Original Nigerian movie available to watch and download.'
          : 'Original non-translated release available to watch and download.',
    matchScore,
    posterUrl: poster,
    backdropUrl: backdrop,
    cast,
    director,
    trailerKey: null,
    trailerUrl: safeImageUrl(trailerObj?.url),
    isOriginal: false,
    isTrending: false,
    releaseDate: typeof raw.releaseDate === 'string' ? raw.releaseDate : '',
    videoUrl: null,
    downloadUrl: null,
    vjName: null,
    vjStreams: [],
    dubs: dubs.length > 0 ? dubs : undefined,
    sourceKind: 'axis',
    isTranslated: false,
    isNigerian: nigerian,
    country: country || undefined,
    hasPlayableStream: raw.hasResource !== false,
  };
}

function getCachedOrProxyYoCinemaCover(rawId: string, coverUrl?: unknown): string | null {
  if (typeof coverUrl === 'string' && coverUrl) {
    const cached = imageRedirectCache.get(coverUrl);
    if (cached && Date.now() - cached.fetchedAt < IMAGE_REDIRECT_TTL_MS) {
      return cached.data;
    }
  }
  if (/^[A-Za-z0-9_-]{6,64}$/.test(rawId)) {
    return `/api/yc-image?id=${encodeURIComponent(rawId)}&kind=cover`;
  }
  return null;
}

async function fetchYoCinemaListWithCovers(pathAndQuery: string): Promise<Movie[]> {
  try {
    const data = await fetchYoCinemaJson<{ movies?: Array<Record<string, unknown>> }>(
      pathAndQuery,
      7000
    );
    const rawList = Array.isArray(data.movies) ? data.movies : [];
    const resolvedCovers = await mapWithConcurrency(rawList, 8, async (item) => {
      const coverUrl = typeof item.cover === 'string' ? item.cover : '';
      const rawId = String(item._id ?? item.id ?? '');
      if (!coverUrl) return null;
      const direct = await resolveYoCinemaRedirectUrl(coverUrl, 3500);
      return direct ?? getCachedOrProxyYoCinemaCover(rawId, coverUrl);
    });
    return rawList.map((item, i) => normalizeYoCinemaItem(item, resolvedCovers[i]));
  } catch {
    return [];
  }
}

async function fetchAllYoCinemaMovies(): Promise<Movie[]> {
  try {
    const firstPage = await fetchYoCinemaJson<{
      movies?: Array<Record<string, unknown>>;
      pagination?: { totalPages?: number; total?: number };
    }>('/movies?limit=100&page=1&sort=latest', 9000);

    const allRaw: Array<Record<string, unknown>> = Array.isArray(firstPage.movies)
      ? [...firstPage.movies]
      : [];

    const totalPages = Math.min(30, Math.max(1, Number(firstPage.pagination?.totalPages) || 1));
    if (totalPages > 1) {
      const pageNumbers = Array.from({ length: totalPages - 1 }, (_, i) => i + 2);
      const pageResults = await mapWithConcurrency(pageNumbers, 4, async (pageNum) => {
        try {
          const pageData = await fetchYoCinemaJson<{ movies?: Array<Record<string, unknown>> }>(
            `/movies?limit=100&page=${pageNum}&sort=latest`,
            9000
          );
          return Array.isArray(pageData.movies) ? pageData.movies : [];
        } catch {
          return [];
        }
      });
      for (const list of pageResults) {
        allRaw.push(...list);
      }
    }

    const seenIds = new Set<string>();
    const uniqueRaw: Array<Record<string, unknown>> = [];
    for (const item of allRaw) {
      const rawId = String(item._id ?? item.id ?? '');
      if (!rawId || seenIds.has(rawId)) continue;
      seenIds.add(rawId);
      uniqueRaw.push(item);
    }

    // Eagerly resolve the first 24 covers and first 8 landscape hero banners;
    // remaining items resolve lazily via /api/yc-image with 24h cache.
    const headSlice = uniqueRaw.slice(0, 24);
    const headCovers = await mapWithConcurrency(headSlice, 8, async (item) => {
      const coverUrl = typeof item.cover === 'string' ? item.cover : '';
      return coverUrl ? await resolveYoCinemaRedirectUrl(coverUrl, 3000) : null;
    });

    const heroSlice = uniqueRaw.slice(0, 8);
    const headHeroes = await mapWithConcurrency(heroSlice, 4, async (item) => {
      const rawId = String(item._id ?? item.id ?? '');
      return /^[A-Za-z0-9_-]{6,64}$/.test(rawId)
        ? await resolveYoCinemaRedirectUrl(`${YOCINEMA_BASE}/movies/${encodeURIComponent(rawId)}/hero`, 6500)
        : null;
    });

    return uniqueRaw.map((item, idx) => {
      const rawId = String(item._id ?? item.id ?? '');
      const cover =
        idx < headCovers.length && headCovers[idx]
          ? headCovers[idx]
          : getCachedOrProxyYoCinemaCover(rawId, item.cover);
      const hero =
        idx < headHeroes.length && headHeroes[idx]
          ? headHeroes[idx]
          : /^[A-Za-z0-9_-]{6,64}$/.test(rawId)
          ? `/api/yc-image?id=${encodeURIComponent(rawId)}&kind=hero`
          : cover;
      return normalizeYoCinemaItem(item, cover, hero);
    });
  } catch {
    return [];
  }
}

async function fetchAxisFeed(
  pathAndQuery: string,
  countryFilter: 'Nigeria' | 'non-nigerian' | 'all' = 'all'
): Promise<Movie[]> {
  try {
    const raw = await fetchAxisJson<{
      results?: Array<Record<string, unknown>>;
      items?: Array<Record<string, unknown>>;
    }>(pathAndQuery, 7000);
    const list = Array.isArray(raw.results)
      ? raw.results
      : Array.isArray(raw.items)
      ? raw.items
      : [];
    return list
      .filter((item) => {
        if (!isAxisPlayable(item)) return false;
        const nigerian = isAxisNigerianCountry(item);
        if (countryFilter === 'Nigeria') return nigerian;
        if (countryFilter === 'non-nigerian') return !nigerian;
        return true;
      })
      .map((item) => normalizeAxisSubject(item));
  } catch {
    return [];
  }
}

async function enrichAxisSpotlightBackdrops(items: Movie[], limit: number): Promise<Movie[]> {
  if (items.length === 0 || limit <= 0) return items;
  const targetSlice = items.slice(0, limit);
  const enrichedSlice = await mapWithConcurrency(targetSlice, 2, async (movie) => {
    if (!movie.detailPath) return movie;
    try {
      const detail = await fetchAxisJson<Record<string, unknown>>(
        `/api/details/${encodeURIComponent(movie.detailPath)}`,
        3500,
        1
      );
      const trailerObj =
        detail.trailer && typeof detail.trailer === 'object'
          ? (detail.trailer as Record<string, unknown>)
          : undefined;
      const widescreen = safeImageUrl(detail.bannerImage ?? trailerObj?.cover);
      if (widescreen) {
        return {
          ...movie,
          backdropUrl: widescreen,
          trailerUrl: movie.trailerUrl ?? safeImageUrl(trailerObj?.url),
        };
      }
    } catch {
      // Keep original cover if detail fetch fails or times out
    }
    return movie;
  });
  return [...enrichedSlice, ...items.slice(limit)];
}

function normalizeSections(rawSections: Record<string, unknown> | undefined): CatalogSections {
  const normList = (val: unknown): Movie[] =>
    Array.isArray(val) ? val.map((item) => normalizeMovie(item as Record<string, unknown>)) : [];

  const rawByGenre =
    rawSections?.byGenre && typeof rawSections.byGenre === 'object'
      ? (rawSections.byGenre as Record<string, unknown>)
      : {};
  const byGenre: Record<string, Movie[]> = {};
  for (const [genreName, list] of Object.entries(rawByGenre)) {
    byGenre[genreName] = normList(list);
  }

  return {
    trending: normList(rawSections?.trending),
    top10: normList(rawSections?.top10),
    tvShows: normList(rawSections?.tvShows),
    movies: normList(rawSections?.movies),
    upcoming: normList(rawSections?.upcoming),
    nonTranslated: [],
    nigerian: [],
    byGenre,
  };
}

function mergeMoviesIntoCatalog(catalog: CatalogResponse, incomingItems: Movie[]): CatalogResponse {
  const existingMap = new Map<string, Movie>();
  for (const item of catalog.all) {
    if (item.id) existingMap.set(item.id, item);
  }

  let added = 0;
  for (const item of incomingItems) {
    if (!item.id || existingMap.has(item.id)) continue;
    existingMap.set(item.id, item);
    added += 1;
  }

  if (added === 0) return catalog;

  const mergedAll = Array.from(existingMap.values());
  const movies = mergedAll.filter((m) => m.type === 'movie');
  const tvShows = mergedAll.filter((m) => m.type === 'series');

  const byGenre: Record<string, Movie[]> = { ...catalog.sections.byGenre };
  for (const item of incomingItems) {
    for (const genreName of item.genres) {
      const list = byGenre[genreName] ?? [];
      if (!list.some((existing) => existing.id === item.id)) {
        byGenre[genreName] = [...list, item];
      }
    }
  }

  return {
    ...catalog,
    all: mergedAll,
    sections: {
      ...catalog.sections,
      movies,
      tvShows,
      byGenre,
    },
    cachedAt: new Date().toISOString(),
  };
}

async function runBackgroundCatalogSweep() {
  if (backgroundSweepStarted || !catalogCache) return;
  backgroundSweepStarted = true;

  const sweepQueries = [
    'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm',
    'n', 'o', 'p', 'r', 's', 't', 'u', 'v', 'w', 'y', 'z',
  ];

  try {
    for (let i = 0; i < sweepQueries.length; i += 3) {
      const batch = sweepQueries.slice(i, i + 3);
      const results = await Promise.allSettled(
        batch.map((q) =>
          fetchUpstreamJson<{ results?: Array<Record<string, unknown>> }>(
            `/api/tmdb/search?q=${encodeURIComponent(q)}&type=all`,
            6000
          )
        )
      );

      const discovered: Movie[] = [];
      for (const res of results) {
        if (res.status !== 'fulfilled') continue;
        for (const rawItem of res.value.results ?? []) {
          const normalized = normalizeMovie(rawItem);
          if (normalized.videoUrl) {
            discovered.push(normalized);
          }
        }
      }

      if (discovered.length > 0 && catalogCache) {
        catalogCache = {
          data: mergeMoviesIntoCatalog(catalogCache.data, discovered),
          fetchedAt: catalogCache.fetchedAt,
        };
      }
    }
  } catch {
    // Non-fatal background enrichment
  }
}

export async function getCatalog(forceRefresh = false): Promise<CatalogResponse> {
  const now = Date.now();
  if (!forceRefresh && catalogCache && now - catalogCache.fetchedAt < CATALOG_TTL_MS) {
    return catalogCache.data;
  }

  if (inflightCatalog) {
    return inflightCatalog;
  }

  inflightCatalog = (async () => {
    try {
      const [primaryRaw, yoCinemaAll, axisTrendingRaw, axisNigerianRaw] = await Promise.all([
        fetchUpstreamJson<Record<string, unknown>>('/api/tmdb/catalog'),
        fetchAllYoCinemaMovies(),
        fetchAxisFeed('/api/trending?limit=24', 'non-nigerian'),
        fetchAxisFeed('/api/browse?country=Nigeria&sort=Latest&type=movie&limit=24', 'Nigeria'),
      ]);

      const enrichmentPromise = Promise.all([
        enrichAxisSpotlightBackdrops(axisTrendingRaw, 4),
        enrichAxisSpotlightBackdrops(axisNigerianRaw, 3),
      ]);

      const fastRace = await Promise.race([
        enrichmentPromise,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1800)),
      ]);

      const [axisTrending, axisNigerian] = fastRace ?? [axisTrendingRaw, axisNigerianRaw];
      if (!fastRace) {
        void enrichmentPromise
          .then(([enrichedTrending, enrichedNigerian]) => {
            if (!catalogCache) return;
            catalogCache = {
              data: {
                ...catalogCache.data,
                sections: {
                  ...catalogCache.data.sections,
                  nonTranslated: enrichedTrending,
                  nigerian: enrichedNigerian,
                },
              },
              fetchedAt: catalogCache.fetchedAt,
            };
          })
          .catch(() => {});
      }

      const sections = normalizeSections(primaryRaw.sections as Record<string, unknown> | undefined);
      sections.nonTranslated = axisTrending;
      sections.nigerian = axisNigerian;

      const featuredBanners = Array.isArray(primaryRaw.featuredBanners)
        ? primaryRaw.featuredBanners.map((b) => normalizeMovie(b as Record<string, unknown>))
        : [];
      const baseAll = Array.isArray(primaryRaw.all)
        ? primaryRaw.all.map((item) => normalizeMovie(item as Record<string, unknown>))
        : [];

      const hero = primaryRaw.hero
        ? normalizeMovie(primaryRaw.hero as Record<string, unknown>)
        : baseAll[0] ?? null;
      const tvHero = primaryRaw.tvHero
        ? normalizeMovie(primaryRaw.tvHero as Record<string, unknown>)
        : null;

      let combined: CatalogResponse = {
        hero,
        tvHero,
        all: baseAll,
        sections,
        cachedAt: new Date().toISOString(),
      };

      const extraPool = [
        ...(hero ? [hero] : []),
        ...(tvHero ? [tvHero] : []),
        ...featuredBanners,
        ...sections.trending,
        ...sections.top10,
        ...sections.movies,
        ...sections.tvShows,
        ...sections.upcoming,
        ...Object.values(sections.byGenre).flat(),
        ...yoCinemaAll,
        ...axisTrending,
        ...axisNigerian,
      ];
      combined = mergeMoviesIntoCatalog(combined, extraPool);

      catalogCache = { data: combined, fetchedAt: Date.now() };
      backgroundSweepStarted = false;
      void runBackgroundCatalogSweep();
      return combined;
    } catch (err) {
      if (catalogCache) {
        return catalogCache.data;
      }
      throw err;
    } finally {
      inflightCatalog = null;
    }
  })();

  return inflightCatalog;
}

async function resolveAxisCaptions(
  detailPath: string,
  season?: number,
  episode?: number
): Promise<SubtitleTrack[]> {
  try {
    const qs = new URLSearchParams();
    if (season && episode) {
      qs.set('season', String(season));
      qs.set('episode', String(episode));
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const raw = await fetchAxisJson<{ captions?: Array<Record<string, unknown>> }>(
      `/api/captions/${encodeURIComponent(detailPath)}${suffix}`,
      5000
    );
    const list = Array.isArray(raw.captions) ? raw.captions : [];
    const tracks: SubtitleTrack[] = [];
    for (const c of list) {
      const url = safeImageUrl(c.url);
      if (!url) continue;
      tracks.push({
        id: String(c.id ?? url),
        lan: typeof c.lan === 'string' && c.lan ? c.lan : String(c.lanName ?? 'und'),
        lanName: typeof c.lanName === 'string' && c.lanName ? c.lanName : String(c.lan ?? 'Subtitles'),
        url,
      });
    }
    return tracks;
  } catch {
    return [];
  }
}

export async function resolvePlayableStream(params: {
  id: string;
  type?: MediaType;
  season?: number;
  episode?: number;
  detailPath?: string;
}): Promise<ResolvedStreamResponse> {
  const cleanId = params.id.trim();
  const season = params.season && params.season > 0 ? Math.floor(params.season) : undefined;
  const episode = params.episode && params.episode > 0 ? Math.floor(params.episode) : undefined;

  const cacheKey = `${cleanId}::${season ?? ''}::${episode ?? ''}::${params.detailPath ?? ''}`;
  const cached = streamCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < STREAM_TTL_MS) {
    return cached.data;
  }

  // Source 2: YoCinema (AMD SERVER 2)
  if (cleanId.startsWith('yc_')) {
    const rawId = cleanId.slice(3);
    const isEp = season !== undefined && episode !== undefined;
    const playPath = isEp
      ? `${YOCINEMA_BASE}/movies/${encodeURIComponent(rawId)}/episodes/${season}/${episode}/play?type=translated`
      : `${YOCINEMA_BASE}/movies/${encodeURIComponent(rawId)}/play?type=translated`;
    const downloadPath = isEp
      ? `${YOCINEMA_BASE}/movies/${encodeURIComponent(rawId)}/episodes/${season}/${episode}/download.mp4?type=translated`
      : `${YOCINEMA_BASE}/movies/${encodeURIComponent(rawId)}/download.mp4?type=translated`;

    const [resolvedPlay, resolvedDownload] = await Promise.all([
      resolveYoCinemaRedirectUrl(playPath, 6000),
      resolveYoCinemaRedirectUrl(downloadPath, 6000),
    ]);

    const result: ResolvedStreamResponse = {
      streamUrl: resolvedPlay ?? resolvedDownload,
      downloadUrl: resolvedDownload ?? resolvedPlay,
    };
    if (result.streamUrl) {
      streamCache.set(cacheKey, { data: result, fetchedAt: Date.now() });
    }
    return result;
  }

  // Source 3: Axis (Non-translated & Nigerian)
  if (cleanId.startsWith('ax_') || params.detailPath) {
    const dPath = params.detailPath || cleanId.replace(/^ax_/, '');
    const isSeries = params.type === 'series' || (season !== undefined && episode !== undefined);
    const epSeason = season ?? 1;
    const epNumber = episode ?? 1;

    const streamEndpoint = isSeries
      ? `/api/tv/${encodeURIComponent(dPath)}?season=${epSeason}&episode=${epNumber}`
      : `/api/movie/${encodeURIComponent(dPath)}`;

    const rawStream = await fetchAxisJson<Record<string, unknown>>(streamEndpoint, 8000);

    const rawQualities = Array.isArray(rawStream.qualities) ? rawStream.qualities : [];
    const freeQualities: StreamQualityOption[] = rawQualities
      .filter((q) => {
        const obj = q as Record<string, unknown>;
        if (obj.vipLocked === true) return false;
        const hasUrl = typeof obj.url === 'string' && obj.url.trim().length > 0;
        const hasDl = typeof obj.downloadUrl === 'string' && obj.downloadUrl.trim().length > 0;
        return hasUrl || hasDl;
      })
      .map((q) => {
        const obj = q as Record<string, unknown>;
        const primaryUrl = safeStreamUrl(obj.url);
        const dlUrl = safeStreamUrl(obj.downloadUrl);
        const url = primaryUrl ?? dlUrl ?? '';
        const dl = dlUrl ?? primaryUrl ?? url;
        const rawMb = Number(obj.size_mb ?? obj.sizeMb);
        const rawBytes = Number(obj.size ?? obj.fileSize);
        const sizeMb =
          Number.isFinite(rawMb) && rawMb > 0
            ? rawMb
            : Number.isFinite(rawBytes) && rawBytes > 0
            ? Math.round((rawBytes / (1024 * 1024)) * 100) / 100
            : undefined;
        return {
          resolution: Number(obj.resolution) || 480,
          sizeMb,
          codec: typeof obj.codec === 'string' ? obj.codec : undefined,
          url,
          downloadUrl: dl,
        };
      })
      .filter((q) => q.url.length > 0)
      .sort((a, b) => b.resolution - a.resolution);

    const bestFreeObj =
      rawStream.best_free && typeof rawStream.best_free === 'object'
        ? (rawStream.best_free as Record<string, unknown>)
        : undefined;
    const bestFreeUrl =
      bestFreeObj && bestFreeObj.vipLocked !== true ? safeStreamUrl(bestFreeObj.url) : null;
    const bestFreeDl =
      bestFreeObj && bestFreeObj.vipLocked !== true
        ? safeStreamUrl(bestFreeObj.downloadUrl) ?? bestFreeUrl
        : null;

    if (freeQualities.length === 0 && (bestFreeUrl || bestFreeDl)) {
      const rawMb = Number(bestFreeObj?.size_mb ?? bestFreeObj?.sizeMb);
      freeQualities.push({
        resolution: Number(bestFreeObj?.resolution) || 480,
        sizeMb: Number.isFinite(rawMb) && rawMb > 0 ? rawMb : undefined,
        codec: typeof bestFreeObj?.codec === 'string' ? bestFreeObj.codec : undefined,
        url: bestFreeUrl ?? bestFreeDl ?? '',
        downloadUrl: bestFreeDl ?? bestFreeUrl ?? '',
      });
    }

    const topQuality = freeQualities[0];
    const streamUrl = topQuality?.url ?? bestFreeUrl ?? null;
    const downloadUrl = topQuality?.downloadUrl ?? bestFreeDl ?? streamUrl;

    const captions = await resolveAxisCaptions(
      dPath,
      isSeries ? epSeason : undefined,
      isSeries ? epNumber : undefined
    );

    const result: ResolvedStreamResponse = {
      streamUrl,
      downloadUrl,
      qualities: freeQualities,
      captions,
    };
    if (streamUrl) {
      streamCache.set(cacheKey, { data: result, fetchedAt: Date.now() });
    }
    return result;
  }

  // Source 1: Lookup from catalog
  const catalog = await getCatalog();
  const match = catalog.all.find((m) => m.id === cleanId);
  return {
    streamUrl: match?.videoUrl ?? null,
    downloadUrl: match?.downloadUrl ?? match?.videoUrl ?? null,
  };
}

async function getYoCinemaMovieDetails(rawId: string): Promise<MovieDetailResponse> {
  const [detailRaw, episodesRes, relatedRes] = await Promise.allSettled([
    fetchYoCinemaJson<Record<string, unknown>>(`/movies/${encodeURIComponent(rawId)}`),
    fetchYoCinemaJson<{ episodes?: Array<Record<string, unknown>> }>(
      `/movies/${encodeURIComponent(rawId)}/episodes`
    ),
    fetchYoCinemaJson<Array<Record<string, unknown>> | { movies?: Array<Record<string, unknown>> }>(
      `/movies/${encodeURIComponent(rawId)}/related?limit=6`
    ),
  ]);

  if (detailRaw.status !== 'fulfilled') {
    throw detailRaw.reason;
  }

  const raw = detailRaw.value;
  const [resolvedCover, resolvedHero] = await Promise.all([
    typeof raw.cover === 'string' ? resolveYoCinemaRedirectUrl(raw.cover, 4500) : Promise.resolve(null),
    typeof raw.heroImage === 'string'
      ? resolveYoCinemaRedirectUrl(raw.heroImage, 4500)
      : Promise.resolve(null),
  ]);

  const movie = normalizeYoCinemaItem(raw, resolvedCover, resolvedHero);

  if (episodesRes.status === 'fulfilled' && Array.isArray(episodesRes.value.episodes)) {
    const eps = episodesRes.value.episodes
      .map((ep, idx) => normalizeEpisode(ep, idx))
      .sort((a, b) => a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber);
    movie.episodes = eps.map((ep) => ({
      ...ep,
      id: `yc_${rawId}::s${ep.seasonNumber}e${ep.episodeNumber}`,
    }));
    movie.seasonsCount = eps.reduce((acc, ep) => Math.max(acc, ep.seasonNumber), 1);
  }

  // Resolve playable stream for movies or first episode of series
  if (movie.type === 'movie') {
    const resolved = await resolvePlayableStream({ id: movie.id, type: 'movie' }).catch(() => ({
      streamUrl: null,
      downloadUrl: null,
    }));
    movie.videoUrl = resolved.streamUrl;
    movie.downloadUrl = resolved.downloadUrl;
  } else if (movie.episodes && movie.episodes.length > 0) {
    const firstEp = movie.episodes[0];
    const resolvedFirst = await resolvePlayableStream({
      id: movie.id,
      type: 'series',
      season: firstEp.seasonNumber,
      episode: firstEp.episodeNumber,
    }).catch(() => ({ streamUrl: null, downloadUrl: null }));
    if (resolvedFirst.streamUrl) {
      firstEp.videoUrl = resolvedFirst.streamUrl;
      firstEp.downloadUrl = resolvedFirst.downloadUrl ?? resolvedFirst.streamUrl;
      movie.videoUrl = resolvedFirst.streamUrl;
      movie.downloadUrl = resolvedFirst.downloadUrl ?? resolvedFirst.streamUrl;
    }
  }

  if (relatedRes.status === 'fulfilled') {
    const rawRel = Array.isArray(relatedRes.value)
      ? relatedRes.value
      : Array.isArray(relatedRes.value?.movies)
      ? relatedRes.value.movies
      : [];
    const relSlice = rawRel.slice(0, 6);
    const relCovers = await mapWithConcurrency(relSlice, 6, async (item) =>
      typeof item.cover === 'string' ? await resolveYoCinemaRedirectUrl(item.cover, 3000) : null
    );
    movie.similarMovies = relSlice.map((item, i) => normalizeYoCinemaItem(item, relCovers[i]));
  }

  return { movie };
}

function buildAxisSeasonEpisodes(detailPath: string, seasonNum: number, maxEp: number, backdrop: string | null): EpisodeItem[] {
  const count = Math.max(1, Math.min(200, maxEp));
  return Array.from({ length: count }, (_, idx) => {
    const epNum = idx + 1;
    return {
      id: `ax_${detailPath}::s${seasonNum}e${epNum}`,
      seasonNumber: seasonNum,
      episodeNumber: epNum,
      title: `Episode ${epNum}`,
      duration: '45m',
      synopsis: '',
      thumbnail: backdrop ?? '',
      videoUrl: '',
    };
  });
}

async function getAxisMovieDetails(detailPath: string): Promise<MovieDetailResponse> {
  const raw = await fetchAxisJson<Record<string, unknown>>(
    `/api/details/${encodeURIComponent(detailPath)}`
  );
  const movie = normalizeAxisSubject(raw);

  if (movie.type === 'series') {
    try {
      const seasonsRaw = await fetchAxisJson<{
        seasonCount?: number;
        seasons?: Array<{ season: number; maxEp: number }>;
      }>(`/api/seasons/${encodeURIComponent(detailPath)}`);

      const seasonsList = Array.isArray(seasonsRaw.seasons) ? seasonsRaw.seasons : [];
      axisSeasonsCache.set(detailPath, { data: seasonsList, fetchedAt: Date.now() });

      const firstSeason = seasonsList[0] ?? { season: 1, maxEp: 1 };
      movie.seasonsCount = seasonsRaw.seasonCount ?? Math.max(1, seasonsList.length);
      movie.episodes = buildAxisSeasonEpisodes(
        detailPath,
        firstSeason.season || 1,
        firstSeason.maxEp || 1,
        movie.backdropUrl
      );

      const firstStream = await resolvePlayableStream({
        id: movie.id,
        type: 'series',
        detailPath,
        season: firstSeason.season || 1,
        episode: 1,
      }).catch(() => ({ streamUrl: null, downloadUrl: null, qualities: undefined, captions: undefined }));

      if (firstStream.streamUrl) {
        movie.videoUrl = firstStream.streamUrl;
        movie.downloadUrl = firstStream.downloadUrl;
        movie.qualities = firstStream.qualities;
        movie.captions = firstStream.captions;
        if (movie.episodes[0]) {
          movie.episodes[0].videoUrl = firstStream.streamUrl;
          movie.episodes[0].downloadUrl = firstStream.downloadUrl ?? firstStream.streamUrl;
        }
      }
    } catch {
      movie.seasonsCount = 1;
    }
  } else {
    const streamRes = await resolvePlayableStream({
      id: movie.id,
      type: 'movie',
      detailPath,
    }).catch(() => ({ streamUrl: null, downloadUrl: null, qualities: undefined, captions: undefined }));

    movie.videoUrl = streamRes.streamUrl;
    movie.downloadUrl = streamRes.downloadUrl;
    movie.qualities = streamRes.qualities;
    movie.captions = streamRes.captions;
  }

  // Attach similar titles from catalog if available
  try {
    const catalog = await getCatalog();
    movie.similarMovies = catalog.all
      .filter(
        (c) =>
          c.id !== movie.id &&
          c.isTranslated === false &&
          (c.isNigerian === movie.isNigerian ||
            c.genres.some((g) => movie.genres.includes(g)))
      )
      .slice(0, 6);
  } catch {
    // Non-fatal
  }

  return { movie };
}

export async function getMovieDetails(params: {
  id: string;
  title: string;
  type: MediaType;
  tmdbId?: string;
  munoId?: string;
  seriesCode?: string;
  videoUrl?: string;
  vjName?: string;
  detailPath?: string;
}): Promise<MovieDetailResponse> {
  if (params.id.startsWith('yc_')) {
    const cacheKey = params.id;
    const cached = detailsCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < STREAM_TTL_MS) {
      return cached.data;
    }
    const result = await getYoCinemaMovieDetails(params.id.slice(3));
    detailsCache.set(cacheKey, { data: result, fetchedAt: Date.now() });
    return result;
  }

  if (params.id.startsWith('ax_') || params.detailPath) {
    const dPath = params.detailPath || params.id.replace(/^ax_/, '');
    const cacheKey = `ax_${dPath}`;
    const cached = detailsCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < STREAM_TTL_MS) {
      return cached.data;
    }
    const result = await getAxisMovieDetails(dPath);
    detailsCache.set(cacheKey, { data: result, fetchedAt: Date.now() });
    return result;
  }

  // Source 1 (AMD SERVER 1)
  const cacheKey = `${params.id}::${params.vjName || ''}::${params.tmdbId || ''}`;
  const cached = detailsCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < DETAIL_TTL_MS) {
    return cached.data;
  }

  const query = new URLSearchParams({
    id: params.id,
    title: params.title,
    type: params.type,
  });
  if (params.tmdbId) query.set('tmdbId', params.tmdbId);
  if (params.munoId) query.set('munoId', params.munoId);
  if (params.seriesCode) query.set('seriesCode', params.seriesCode);
  if (params.videoUrl) query.set('videoUrl', params.videoUrl);
  if (params.vjName) query.set('vjName', params.vjName);

  try {
    const raw = await fetchUpstreamJson<{ movie?: Record<string, unknown> }>(
      `/api/tmdb/details?${query.toString()}`
    );
    if (raw.movie) {
      const normalized: MovieDetailResponse = { movie: normalizeMovie(raw.movie) };
      detailsCache.set(cacheKey, { data: normalized, fetchedAt: Date.now() });
      return normalized;
    }
  } catch {
    // Fall back to cached catalog lookup below
  }

  const catalog = await getCatalog();
  const fallback = catalog.all.find((m) => m.id === params.id);
  if (!fallback) {
    throw new Error('Movie details unavailable');
  }
  const similarMovies = catalog.all
    .filter(
      (candidate) =>
        candidate.id !== fallback.id &&
        candidate.genres.some((g) => fallback.genres.includes(g))
    )
    .slice(0, 6);

  return {
    movie: {
      ...fallback,
      similarMovies,
    },
  };
}

export async function getSeasonEpisodes(params: {
  tmdbId: string;
  season: string;
  backdrop?: string;
  seriesCode?: string;
  detailPath?: string;
}): Promise<SeasonEpisodesResponse> {
  if (params.detailPath) {
    const seasonNum = Math.max(1, Number(params.season) || 1);
    let seasonsList = axisSeasonsCache.get(params.detailPath)?.data;
    if (!seasonsList) {
      const seasonsRaw = await fetchAxisJson<{
        seasons?: Array<{ season: number; maxEp: number }>;
      }>(`/api/seasons/${encodeURIComponent(params.detailPath)}`);
      seasonsList = Array.isArray(seasonsRaw.seasons) ? seasonsRaw.seasons : [];
      axisSeasonsCache.set(params.detailPath, { data: seasonsList, fetchedAt: Date.now() });
    }
    const found = seasonsList.find((s) => Number(s.season) === seasonNum);
    const maxEp = found?.maxEp ?? 1;
    const episodes = buildAxisSeasonEpisodes(
      params.detailPath,
      seasonNum,
      maxEp,
      params.backdrop ? safeImageUrl(params.backdrop) : null
    );
    return { episodes };
  }

  const cacheKey = `${params.tmdbId}::${params.season}::${params.seriesCode || ''}`;
  const cached = seasonCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < DETAIL_TTL_MS) {
    return cached.data;
  }

  const query = new URLSearchParams({
    tmdbId: params.tmdbId,
    season: params.season,
  });
  if (params.backdrop) query.set('backdrop', params.backdrop);
  if (params.seriesCode) query.set('seriesCode', params.seriesCode);

  const raw = await fetchUpstreamJson<{ episodes?: Array<Record<string, unknown>> }>(
    `/api/tmdb/season?${query.toString()}`
  );
  const episodes = (raw.episodes ?? []).map((ep, idx) => normalizeEpisode(ep, idx));
  const result = { episodes };
  seasonCache.set(cacheKey, { data: result, fetchedAt: Date.now() });
  return result;
}

export async function searchCatalog(params: {
  query: string;
  type?: MediaTypeFilter;
}): Promise<MovieSearchResponse> {
  const q = params.query.trim();
  const type: MediaTypeFilter =
    params.type === 'movie' || params.type === 'series' ? params.type : 'all';

  if (!q) {
    return { query: '', type, results: [], total: 0 };
  }

  const cacheKey = `${q.toLowerCase()}::${type}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < SEARCH_TTL_MS) {
    return cached.data;
  }

  const queryParams = new URLSearchParams({ q, type });
  const ycParams = new URLSearchParams({ search: q, limit: '100' });
  if (type === 'movie' || type === 'series') {
    ycParams.set('type', type);
  }
  const axisParams = new URLSearchParams({ q, limit: '40' });

  const [amd1Res, amd2Res, axisRes, catalogRes] = await Promise.allSettled([
    fetchUpstreamJson<{ results?: Array<Record<string, unknown>> }>(
      `/api/tmdb/search?${queryParams.toString()}`
    ),
    fetchYoCinemaListWithCovers(`/movies?${ycParams.toString()}`),
    fetchAxisFeed(`/api/search?${axisParams.toString()}`, 'all'),
    getCatalog(),
  ]);

  const qLower = q.toLowerCase();

  // 1. Source 1 (AMD SERVER 1) — translated
  const amd1Upstream =
    amd1Res.status === 'fulfilled'
      ? (amd1Res.value.results ?? []).map((item) => normalizeMovie(item))
      : [];

  const localAmd1Matches =
    catalogRes.status === 'fulfilled'
      ? catalogRes.value.all.filter((item) => {
          if (item.sourceKind !== 'amd1') return false;
          if (type !== 'all' && item.type !== type) return false;
          return (
            item.title.toLowerCase().includes(qLower) ||
            item.genres.some((g) => g.toLowerCase().includes(qLower)) ||
            (item.vjName?.toLowerCase().includes(qLower) ?? false) ||
            item.cast.some((c) => c.toLowerCase().includes(qLower))
          );
        })
      : [];

  const amd1Seen = new Set<string>();
  const amd1List: Movie[] = [];
  for (const item of [...localAmd1Matches, ...amd1Upstream]) {
    if (type !== 'all' && item.type !== type) continue;
    const key = item.id || normalizeTitleKey(item.title);
    if (!amd1Seen.has(key)) {
      amd1Seen.add(key);
      amd1List.push({
        ...item,
        sourceKind: 'amd1',
        serverLabel: 'AMD SERVER 1',
        isTranslated: true,
      });
    }
  }

  // 2. Source 2 (AMD SERVER 2 - YoCinema) — translated
  const amd2Raw = amd2Res.status === 'fulfilled' ? amd2Res.value : [];
  const localAmd2Matches =
    catalogRes.status === 'fulfilled'
      ? catalogRes.value.all.filter((item) => {
          if (item.sourceKind !== 'amd2') return false;
          if (type !== 'all' && item.type !== type) return false;
          return (
            item.title.toLowerCase().includes(qLower) ||
            item.genres.some((g) => g.toLowerCase().includes(qLower)) ||
            (item.vjName?.toLowerCase().includes(qLower) ?? false)
          );
        })
      : [];

  const amd2Seen = new Set<string>();
  const amd2List: Movie[] = [];
  for (const item of [...amd2Raw, ...localAmd2Matches]) {
    if (type !== 'all' && item.type !== type) continue;
    const key = item.id || normalizeTitleKey(item.title);
    if (!amd2Seen.has(key)) {
      amd2Seen.add(key);
      amd2List.push({
        ...item,
        sourceKind: 'amd2',
        serverLabel: 'AMD SERVER 2',
        isTranslated: true,
      });
    }
  }

  // Detect titles appearing in BOTH Translated API 1 and Translated API 2 -> show AMD SERVER 1 / AMD SERVER 2 badges
  const amd1TitleKeys = new Set(amd1List.map((m) => normalizeTitleKey(m.title)).filter(Boolean));
  const amd2TitleKeys = new Set(amd2List.map((m) => normalizeTitleKey(m.title)).filter(Boolean));

  const overlapKeys = new Set<string>();
  for (const k of amd1TitleKeys) {
    if (amd2TitleKeys.has(k)) overlapKeys.add(k);
  }

  const translatedResults: Movie[] = [...amd1List, ...amd2List].map((m) => {
    const titleKey = normalizeTitleKey(m.title);
    return {
      ...m,
      showServerBadge: overlapKeys.has(titleKey),
    };
  });

  // Sort translated results so exact/prefix matches & overlapping titles sit cleanly together
  translatedResults.sort((a, b) => {
    const aExact = a.title.toLowerCase() === qLower ? 0 : a.title.toLowerCase().startsWith(qLower) ? 1 : 2;
    const bExact = b.title.toLowerCase() === qLower ? 0 : b.title.toLowerCase().startsWith(qLower) ? 1 : 2;
    if (aExact !== bExact) return aExact - bExact;
    const titleCmp = a.title.localeCompare(b.title);
    if (titleCmp !== 0) return titleCmp;
    return (a.serverLabel || '').localeCompare(b.serverLabel || '');
  });

  // 3. Source 3 (Axis) — Non-Translated & Nigerian movies/series (ALWAYS ordered BELOW translated)
  const axisRaw = axisRes.status === 'fulfilled' ? axisRes.value : [];
  const axisSeen = new Set<string>();
  const nonTranslatedResults: Movie[] = [];
  for (const item of axisRaw) {
    if (type !== 'all' && item.type !== type) continue;
    const key = item.id;
    if (!axisSeen.has(key)) {
      axisSeen.add(key);
      nonTranslatedResults.push({
        ...item,
        sourceKind: 'axis',
        isTranslated: false,
      });
    }
  }

  const combined = [...translatedResults, ...nonTranslatedResults];

  const response: MovieSearchResponse = {
    query: q,
    type,
    results: combined,
    total: combined.length,
  };

  searchCache.set(cacheKey, { data: response, fetchedAt: Date.now() });
  return response;
}

function isExposedUpstreamHost(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return (
      host.includes('yocinema.cc.cd') ||
      host.includes('yocinema.dpdns.org') ||
      host.includes('netflux.ai.studio')
    );
  } catch {
    return true;
  }
}

export async function getShareMetadata(
  id: string,
  type?: MediaType
): Promise<{
  title: string;
  description: string;
  bannerUrl: string | null;
} | null> {
  const cleanId = id.trim();
  if (!cleanId) return null;

  let movie: Movie | undefined;
  if (catalogCache?.data) {
    movie = catalogCache.data.all.find((m) => m.id === cleanId);
  }

  if (!movie) {
    try {
      const detail = await getMovieDetails({
        id: cleanId,
        title: '',
        type: type === 'series' ? 'series' : 'movie',
        detailPath: cleanId.startsWith('ax_') ? cleanId.slice(3) : undefined,
      });
      movie = detail.movie;
    } catch {
      return null;
    }
  }

  if (!movie) return null;

  let bannerUrl: string | null = movie.backdropUrl ?? movie.posterUrl ?? null;
  if (bannerUrl && bannerUrl.startsWith('/api/yc-image')) {
    const rawId = cleanId.replace(/^yc_/, '');
    bannerUrl = await resolveYoCinemaImageById(rawId, 'hero');
  }

  if (bannerUrl && isExposedUpstreamHost(bannerUrl)) {
    bannerUrl = null;
  }

  const labelParts = [
    movie.type === 'series' ? 'Series' : 'Movie',
    movie.year ? String(movie.year) : null,
    movie.genres.slice(0, 2).join(', ') || null,
  ].filter(Boolean);

  const prefix = labelParts.length > 0 ? `${labelParts.join(' · ')} — ` : '';
  const description = `${prefix}${movie.synopsis}`.slice(0, 220);

  return {
    title: `${movie.title}${movie.year ? ` (${movie.year})` : ''} — Charma Movies`,
    description,
    bannerUrl,
  };
}

