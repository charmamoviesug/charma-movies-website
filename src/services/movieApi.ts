import { apiUrl, rewriteApiAssetUrl } from './apiConfig';
import { startDownload, type StartDownloadMetadata } from './downloadManager';
import type {
  CatalogResponse,
  EpisodeItem,
  MediaType,
  MediaTypeFilter,
  Movie,
  MovieDetailResponse,
  MovieSearchResponse,
  ResolvedStreamResponse,
  SeasonEpisodesResponse,
} from '../types/movie';

let catalogCache: CatalogResponse | null = null;
let inflightCatalog: Promise<CatalogResponse> | null = null;

const detailsCache = new Map<string, { movie: Movie; fetchedAt: number }>();
const seasonCache = new Map<string, EpisodeItem[]>();

function rewriteEpisodeUrls(ep: EpisodeItem): EpisodeItem {
  return {
    ...ep,
    thumbnail: rewriteApiAssetUrl(ep.thumbnail) ?? ep.thumbnail,
  };
}

function rewriteMovieUrls(movie: Movie): Movie {
  return {
    ...movie,
    posterUrl: rewriteApiAssetUrl(movie.posterUrl),
    backdropUrl: rewriteApiAssetUrl(movie.backdropUrl),
    episodes: movie.episodes?.map(rewriteEpisodeUrls),
    similarMovies: movie.similarMovies?.map(rewriteMovieUrls),
  };
}

function rewriteCatalogUrls(catalog: CatalogResponse): CatalogResponse {
  const byGenre: Record<string, Movie[]> = {};
  for (const [k, list] of Object.entries(catalog.sections.byGenre ?? {})) {
    byGenre[k] = list.map(rewriteMovieUrls);
  }
  return {
    ...catalog,
    hero: catalog.hero ? rewriteMovieUrls(catalog.hero) : null,
    tvHero: catalog.tvHero ? rewriteMovieUrls(catalog.tvHero) : null,
    all: (catalog.all ?? []).map(rewriteMovieUrls),
    sections: {
      ...catalog.sections,
      trending: (catalog.sections.trending ?? []).map(rewriteMovieUrls),
      top10: (catalog.sections.top10 ?? []).map(rewriteMovieUrls),
      tvShows: (catalog.sections.tvShows ?? []).map(rewriteMovieUrls),
      movies: (catalog.sections.movies ?? []).map(rewriteMovieUrls),
      upcoming: (catalog.sections.upcoming ?? []).map(rewriteMovieUrls),
      nonTranslated: catalog.sections.nonTranslated?.map(rewriteMovieUrls),
      nigerian: catalog.sections.nigerian?.map(rewriteMovieUrls),
      byGenre,
    },
  };
}

function mergeMovieDetails(base: Movie, incoming: Movie): Movie {
  return {
    ...base,
    ...incoming,
    cast: incoming.cast && incoming.cast.length > 0 ? incoming.cast : base.cast,
    genres: incoming.genres && incoming.genres.length > 0 ? incoming.genres : base.genres,
    vjStreams:
      incoming.vjStreams && incoming.vjStreams.length > 0 ? incoming.vjStreams : base.vjStreams,
    episodes:
      incoming.episodes && incoming.episodes.length > 0 ? incoming.episodes : base.episodes,
    similarMovies:
      incoming.similarMovies && incoming.similarMovies.length > 0
        ? incoming.similarMovies
        : base.similarMovies,
    serverLabel: incoming.serverLabel ?? base.serverLabel,
    showServerBadge: base.showServerBadge ?? incoming.showServerBadge,
  };
}

export async function fetchCatalog(forceRefresh = false): Promise<CatalogResponse> {
  if (!forceRefresh && catalogCache) {
    return catalogCache;
  }

  if (!forceRefresh && inflightCatalog) {
    return inflightCatalog;
  }

  inflightCatalog = (async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(
          apiUrl(`/api/tmdb/catalog${forceRefresh ? '?refresh=1' : ''}`)
        );
        if (!res.ok) {
          throw new Error(`Catalog request failed (${res.status})`);
        }
        const data = rewriteCatalogUrls((await res.json()) as CatalogResponse);
        catalogCache = data;
        return data;
      } catch (err) {
        lastError = err;
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 400));
        }
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Failed to load catalog');
  })().finally(() => {
    inflightCatalog = null;
  });

  return inflightCatalog;
}

export async function fetchMovieDetails(movie: Movie, signal?: AbortSignal): Promise<Movie> {
  const cacheKey = `${movie.id}::${movie.vjName ?? ''}::${movie.tmdbId ?? ''}`;
  const isExpiringSource = movie.id.startsWith('yc_') || movie.id.startsWith('ax_');
  const ttl = isExpiringSource ? 50_000 : 15 * 60_000;
  const cached = detailsCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < ttl) {
    return cached.movie;
  }

  const params = new URLSearchParams({
    id: movie.id,
    title: movie.title,
    type: movie.type,
  });
  if (movie.tmdbId) params.set('tmdbId', String(movie.tmdbId));
  if (movie.munoId !== undefined) params.set('munoId', String(movie.munoId));
  if (movie.seriesCode) params.set('seriesCode', movie.seriesCode);
  if (movie.videoUrl) params.set('videoUrl', movie.videoUrl);
  if (movie.vjName) params.set('vjName', movie.vjName);
  if (movie.detailPath) params.set('detailPath', movie.detailPath);

  const res = await fetch(apiUrl(`/api/tmdb/details?${params.toString()}`), { signal });
  if (!res.ok) {
    throw new Error(`Details request failed (${res.status})`);
  }

  const data = (await res.json()) as MovieDetailResponse;
  if (!data.movie) return movie;

  const merged = rewriteMovieUrls(mergeMovieDetails(movie, data.movie));
  detailsCache.set(cacheKey, { movie: merged, fetchedAt: Date.now() });
  return merged;
}

export async function fetchSeasonEpisodes(
  tmdbId: number | undefined,
  seasonNumber: number,
  backdrop?: string | null,
  seriesCode?: string,
  detailPath?: string,
  signal?: AbortSignal
): Promise<EpisodeItem[]> {
  const cacheKey = `${tmdbId ?? ''}::${detailPath ?? ''}::${seasonNumber}::${seriesCode ?? ''}`;
  const cached = seasonCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const params = new URLSearchParams({
    season: String(seasonNumber),
  });
  if (tmdbId) params.set('tmdbId', String(tmdbId));
  if (detailPath) params.set('detailPath', detailPath);
  if (backdrop) params.set('backdrop', backdrop);
  if (seriesCode) params.set('seriesCode', seriesCode);

  const res = await fetch(apiUrl(`/api/tmdb/season?${params.toString()}`), { signal });
  if (!res.ok) {
    throw new Error(`Season request failed (${res.status})`);
  }

  const data = (await res.json()) as SeasonEpisodesResponse;
  const episodes = (data.episodes ?? []).map(rewriteEpisodeUrls);
  seasonCache.set(cacheKey, episodes);
  return episodes;
}

export async function resolveStreamForTitle(params: {
  id: string;
  type: MediaType;
  season?: number;
  episode?: number;
  detailPath?: string;
}): Promise<ResolvedStreamResponse> {
  const qs = new URLSearchParams({
    id: params.id,
    type: params.type,
  });
  if (params.season) qs.set('season', String(params.season));
  if (params.episode) qs.set('episode', String(params.episode));
  if (params.detailPath) qs.set('detailPath', params.detailPath);

  const res = await fetch(apiUrl(`/api/stream/resolve?${qs.toString()}`));
  if (!res.ok) {
    throw new Error('Unable to fetch stream link.');
  }
  return (await res.json()) as ResolvedStreamResponse;
}

export async function searchMoviesCatalog(
  query: string,
  type: MediaTypeFilter = 'all',
  signal?: AbortSignal
): Promise<MovieSearchResponse> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { query: '', type, results: [], total: 0 };
  }

  const params = new URLSearchParams({ q: trimmed, type });
  const res = await fetch(apiUrl(`/api/tmdb/search?${params.toString()}`), { signal });
  if (!res.ok) {
    throw new Error(`Search request failed (${res.status})`);
  }
  const payload = (await res.json()) as MovieSearchResponse;
  return {
    ...payload,
    results: (payload.results ?? []).map(rewriteMovieUrls),
  };
}

export function buildStreamProxyUrl(rawUrl: string, remux = false): string {
  return apiUrl(`/api/stream?url=${encodeURIComponent(rawUrl)}${remux ? '&remux=1' : ''}`);
}

export function buildCaptionVttUrl(rawUrl: string): string {
  return apiUrl(`/api/captions/vtt?url=${encodeURIComponent(rawUrl)}`);
}

export function triggerFileDownload(
  rawUrl: string,
  title: string,
  options?: StartDownloadMetadata
) {
  void startDownload(rawUrl, title, options);
}

export async function resolveAndDownloadMovie(movie: Movie): Promise<void> {
  const resumable = movie.sourceKind === 'amd2' || movie.id.startsWith('yc_') || movie.id.startsWith('ax_');
  const sourceMeta = {
    movieId: movie.id,
    type: movie.type,
    detailPath: movie.detailPath,
    season: movie.type === 'series' ? 1 : undefined,
    episode: movie.type === 'series' ? 1 : undefined,
  };
  const subtitle = movie.vjName ?? (movie.type === 'series' ? 'S01 E01' : movie.quality);

  const direct = movie.downloadUrl ?? movie.videoUrl;
  if (direct) {
    void startDownload(direct, movie.title, {
      resumable,
      movie,
      subtitle,
      sourceMeta,
    });
    return;
  }

  const resolved = await resolveStreamForTitle({
    id: movie.id,
    type: movie.type,
    detailPath: movie.detailPath,
    season: movie.type === 'series' ? 1 : undefined,
    episode: movie.type === 'series' ? 1 : undefined,
  });
  const target = resolved.downloadUrl ?? resolved.streamUrl;
  if (target) {
    void startDownload(target, movie.title, {
      resumable,
      movie,
      subtitle,
      sourceMeta,
    });
  }
}

export async function reportTitleIssue(payload: {
  movieId: string;
  title: string;
  category: string;
  details: string;
}): Promise<{ ok: boolean; reportId: string }> {
  const res = await fetch(apiUrl('/api/report-issue'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error('Unable to submit issue report.');
  }
  return (await res.json()) as { ok: boolean; reportId: string };
}
