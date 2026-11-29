import type {
  SportsClip,
  SportsFeedResponse,
  SportsLeague,
  SportsMatch,
  SportsMatchStatus,
} from '../src/types/sports.ts';

const AXIS_BASE = 'https://axis.yocinema.dpdns.org';
const FETCH_TIMEOUT_MS = 12_000;

const LEAGUES_TTL_MS = 60 * 60 * 1000; // 1 hour
const LIVE_TTL_MS = 45 * 1000; // 45 seconds
const FEED_TTL_MS = 45 * 1000; // 45 seconds
const SCHEDULE_TTL_MS = 3 * 60 * 1000; // 3 minutes
const MEDIA_TTL_MS = 10 * 60 * 1000; // 10 minutes
const EVENT_TTL_MS = 25 * 1000; // 25 seconds

interface CachedEntry<T> {
  data: T;
  fetchedAt: number;
}

let leaguesCache: CachedEntry<SportsLeague[]> | null = null;
let inflightLeagues: Promise<SportsLeague[]> | null = null;
const liveCache = new Map<string, CachedEntry<SportsMatch[]>>();
const scheduleCache = new Map<string, CachedEntry<SportsMatch[]>>();
let mediaCache: CachedEntry<SportsMatch[]> | null = null;
const eventCache = new Map<string, CachedEntry<SportsMatch>>();
const feedCache = new Map<string, CachedEntry<SportsFeedResponse>>();
const inflightFeed = new Map<string, Promise<SportsFeedResponse>>();

function getApiKey(): string {
  return (process.env.YOCINEMA_API_KEY || '').trim();
}

function safeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function normalizeStatus(raw: unknown): SportsMatchStatus {
  if (
    raw === 'live' ||
    raw === 'scheduled' ||
    raw === 'finished' ||
    raw === 'postponed' ||
    raw === 'cancelled'
  ) {
    return raw;
  }
  return 'unknown';
}

function normalizeClips(rawList: unknown): SportsClip[] {
  if (!Array.isArray(rawList)) return [];
  const clips: SportsClip[] = [];
  for (const item of rawList) {
    const obj = item as Record<string, unknown>;
    const url = safeHttpUrl(obj?.url);
    if (!url) continue;
    clips.push({
      id: String(obj.id ?? url),
      title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : 'Match Clip',
      url,
      cover: safeHttpUrl(obj.cover),
      durationSeconds: typeof obj.durationSeconds === 'number' ? obj.durationSeconds : undefined,
      createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : undefined,
    });
  }
  return clips;
}

function normalizeTeam(raw: unknown, fallbackName: string) {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const name =
    typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : fallbackName;
  const abbr =
    typeof obj.abbreviation === 'string' && obj.abbreviation.trim()
      ? obj.abbreviation.trim().toUpperCase()
      : name.slice(0, 3).toUpperCase();
  const score =
    typeof obj.score === 'number' && Number.isFinite(obj.score) ? obj.score : null;

  return {
    id: String(obj.id ?? name),
    name,
    abbreviation: abbr,
    score,
    logo: safeHttpUrl(obj.logo),
  };
}

function normalizeMatch(raw: Record<string, unknown>): SportsMatch {
  const teamsObj = (raw.teams && typeof raw.teams === 'object'
    ? raw.teams
    : {}) as Record<string, unknown>;
  const liveStreamObj = (raw.liveStream && typeof raw.liveStream === 'object'
    ? raw.liveStream
    : {}) as Record<string, unknown>;

  return {
    id: String(raw.id ?? ''),
    sport: typeof raw.sport === 'string' && raw.sport ? raw.sport : 'football',
    league: typeof raw.league === 'string' && raw.league ? raw.league : 'International',
    leagueId: String(raw.leagueId ?? ''),
    leagueLogo: safeHttpUrl(raw.leagueLogo),
    round: typeof raw.round === 'string' && raw.round ? raw.round : undefined,
    season: typeof raw.season === 'string' && raw.season ? raw.season : undefined,
    teams: {
      home: normalizeTeam(teamsObj.home, 'Home'),
      away: normalizeTeam(teamsObj.away, 'Away'),
    },
    status: normalizeStatus(raw.status),
    timeDesc: typeof raw.timeDesc === 'string' && raw.timeDesc ? raw.timeDesc : null,
    startTime: typeof raw.startTime === 'string' ? raw.startTime : '',
    endTime: typeof raw.endTime === 'string' ? raw.endTime : null,
    liveStream: {
      available: Boolean(liveStreamObj.available),
      format: typeof liveStreamObj.format === 'string' ? liveStreamObj.format : null,
      url: safeHttpUrl(liveStreamObj.url),
      authorized: Boolean(liveStreamObj.authorized),
    },
    replay: normalizeClips(raw.replay),
    highlights: normalizeClips(raw.highlights),
  };
}

async function fetchAxisSportsJson<T>(pathAndQuery: string): Promise<T> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('Sports API key is not configured on the server.');
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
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
          `Sports API error (${response.status})`;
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
      if (attempt < 2 && isTransient) {
        await new Promise((resolve) => setTimeout(resolve, attempt === 0 ? 400 : 1000));
        continue;
      }
      break;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Sports upstream request failed');
}

export async function getSportsLeagues(): Promise<SportsLeague[]> {
  const now = Date.now();
  if (leaguesCache && now - leaguesCache.fetchedAt < LEAGUES_TTL_MS) {
    return leaguesCache.data;
  }

  if (inflightLeagues) {
    return inflightLeagues;
  }

  inflightLeagues = (async () => {
    try {
      const raw = await fetchAxisSportsJson<{ items?: Array<Record<string, unknown>> }>(
        '/api/sports/leagues'
      );
      const items: SportsLeague[] = (raw.items ?? [])
        .map((entry) => ({
          id: String(entry.id ?? ''),
          name: typeof entry.name === 'string' ? entry.name.trim() : 'League',
          localName: typeof entry.localName === 'string' ? entry.localName.trim() : undefined,
        }))
        .filter((l) => l.id.length > 0 && l.name.length > 0);

      leaguesCache = { data: items, fetchedAt: Date.now() };
      return items;
    } catch (err) {
      if (leaguesCache) {
        return leaguesCache.data;
      }
      const msg = err instanceof Error ? err.message : '';
      if (/verification|unreachable|timeout/i.test(msg)) {
        return [];
      }
      throw err;
    } finally {
      inflightLeagues = null;
    }
  })();

  return inflightLeagues;
}

async function fetchLiveMatches(leagueId?: string): Promise<SportsMatch[]> {
  const key = leagueId || '__all__';
  const cached = liveCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < LIVE_TTL_MS) {
    return cached.data;
  }

  const collected: SportsMatch[] = [];
  let cursor: string | null = null;

  for (let page = 0; page < 4; page++) {
    const params = new URLSearchParams({ limit: '50' });
    if (leagueId) params.set('leagueId', leagueId);
    if (cursor) params.set('cursor', cursor);

    const raw = await fetchAxisSportsJson<{
      items?: Array<Record<string, unknown>>;
      hasMore?: boolean;
      nextCursor?: string | null;
    }>(`/api/sports/live?${params.toString()}`);

    for (const entry of raw.items ?? []) {
      collected.push(normalizeMatch(entry));
    }

    if (!raw.hasMore || !raw.nextCursor) break;
    cursor = raw.nextCursor;
  }

  collected.sort(
    (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
  );
  liveCache.set(key, { data: collected, fetchedAt: Date.now() });
  return collected;
}

async function fetchScheduleMatches(leagueId?: string): Promise<SportsMatch[]> {
  const key = leagueId || '__all__';
  const cached = scheduleCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < SCHEDULE_TTL_MS) {
    return cached.data;
  }

  const params = new URLSearchParams({ limit: '60' });
  if (leagueId) params.set('leagueId', leagueId);

  const raw = await fetchAxisSportsJson<{ items?: Array<Record<string, unknown>> }>(
    `/api/sports/schedule?${params.toString()}`
  );
  const items = (raw.items ?? []).map((entry) => normalizeMatch(entry));
  scheduleCache.set(key, { data: items, fetchedAt: Date.now() });
  return items;
}

async function fetchMediaMatches(): Promise<SportsMatch[]> {
  if (mediaCache && Date.now() - mediaCache.fetchedAt < MEDIA_TTL_MS) {
    return mediaCache.data;
  }

  const raw = await fetchAxisSportsJson<{ items?: Array<Record<string, unknown>> }>(
    '/api/sports/media?days=14&limit=40'
  );
  const items = (raw.items ?? []).map((entry) => normalizeMatch(entry));
  mediaCache = { data: items, fetchedAt: Date.now() };
  return items;
}

function mergeMatchRecord(existing: SportsMatch | undefined, incoming: SportsMatch): SportsMatch {
  if (!existing) return incoming;
  return {
    ...existing,
    ...incoming,
    status:
      existing.status === 'live' && incoming.status !== 'live'
        ? existing.status
        : incoming.status,
    timeDesc: incoming.timeDesc ?? existing.timeDesc,
    liveStream: incoming.liveStream.url
      ? incoming.liveStream
      : existing.liveStream.available
      ? existing.liveStream
      : incoming.liveStream,
    replay: incoming.replay.length > 0 ? incoming.replay : existing.replay,
    highlights: incoming.highlights.length > 0 ? incoming.highlights : existing.highlights,
  };
}

function kickoffMs(match: SportsMatch): number {
  const ts = new Date(match.startTime).getTime();
  return Number.isFinite(ts) ? ts : 0;
}

function buildFeedPayload(
  mergedList: SportsMatch[],
  degraded = false
): SportsFeedResponse {
  const live = mergedList
    .filter((m) => m.status === 'live')
    .sort((a, b) => kickoffMs(a) - kickoffMs(b));

  const upcoming = mergedList
    .filter((m) => m.status === 'scheduled')
    .sort((a, b) => kickoffMs(a) - kickoffMs(b));

  const fixtures = mergedList
    .filter(
      (m) =>
        m.status === 'scheduled' ||
        m.status === 'live' ||
        m.status === 'finished' ||
        m.status === 'postponed' ||
        m.status === 'cancelled'
    )
    .sort((a, b) => {
      const aPri = a.status === 'live' ? 0 : a.status === 'scheduled' ? 1 : 2;
      const bPri = b.status === 'live' ? 0 : b.status === 'scheduled' ? 1 : 2;
      if (aPri !== bPri) return aPri - bPri;
      return aPri <= 1 ? kickoffMs(a) - kickoffMs(b) : kickoffMs(b) - kickoffMs(a);
    });

  const replays = mergedList
    .filter((m) => m.replay.length > 0)
    .sort((a, b) => kickoffMs(b) - kickoffMs(a));

  const highlights = mergedList
    .filter((m) => m.highlights.length > 0)
    .sort((a, b) => kickoffMs(b) - kickoffMs(a));

  const all = [...mergedList].sort((a, b) => {
    const rank = (s: SportsMatchStatus) =>
      s === 'live' ? 0 : s === 'scheduled' ? 1 : s === 'finished' ? 2 : 3;
    const diff = rank(a.status) - rank(b.status);
    if (diff !== 0) return diff;
    return rank(a.status) <= 1
      ? kickoffMs(a) - kickoffMs(b)
      : kickoffMs(b) - kickoffMs(a);
  });

  return {
    all,
    live,
    upcoming,
    fixtures,
    replays,
    highlights,
    fetchedAt: new Date().toISOString(),
    degraded: degraded || undefined,
  };
}

export async function getSportsFeed(leagueId?: string): Promise<SportsFeedResponse> {
  const cleanLeagueId = leagueId && leagueId !== 'all' ? leagueId.trim() : undefined;
  const cacheKey = cleanLeagueId || '__all__';

  const cached = feedCache.get(cacheKey);
  if (cached && !cached.data.degraded && Date.now() - cached.fetchedAt < FEED_TTL_MS) {
    return cached.data;
  }

  const existingInflight = inflightFeed.get(cacheKey);
  if (existingInflight) {
    return existingInflight;
  }

  const job = (async (): Promise<SportsFeedResponse> => {
    const [liveRes, scheduleRes, mediaRes] = await Promise.allSettled([
      fetchLiveMatches(cleanLeagueId),
      fetchScheduleMatches(cleanLeagueId),
      fetchMediaMatches(),
    ]);

    const liveRaw = liveRes.status === 'fulfilled' ? liveRes.value : [];
    const scheduleRaw = scheduleRes.status === 'fulfilled' ? scheduleRes.value : [];
    const mediaAll = mediaRes.status === 'fulfilled' ? mediaRes.value : [];
    const mediaRaw = cleanLeagueId
      ? mediaAll.filter((m) => m.leagueId === cleanLeagueId)
      : mediaAll;

    if (
      liveRes.status === 'rejected' &&
      scheduleRes.status === 'rejected' &&
      mediaRes.status === 'rejected'
    ) {
      if (cached) {
        return { ...cached.data, degraded: true };
      }
      if (cleanLeagueId) {
        const allCached = feedCache.get('__all__');
        if (allCached) {
          const filtered = allCached.data.all.filter((m) => m.leagueId === cleanLeagueId);
          return buildFeedPayload(filtered, true);
        }
      }
      const errMsg = liveRes.reason instanceof Error ? liveRes.reason.message : '';
      if (/verification|unreachable|timeout|upstream|fetch/i.test(errMsg)) {
        return buildFeedPayload([], true);
      }
      throw liveRes.reason instanceof Error
        ? liveRes.reason
        : new Error('Unable to load sports matches right now.');
    }

    const mergedMap = new Map<string, SportsMatch>();
    for (const m of [...scheduleRaw, ...mediaRaw, ...liveRaw]) {
      if (!m.id) continue;
      mergedMap.set(m.id, mergeMatchRecord(mergedMap.get(m.id), m));
    }

    const payload = buildFeedPayload(Array.from(mergedMap.values()), false);
    feedCache.set(cacheKey, { data: payload, fetchedAt: Date.now() });
    return payload;
  })().finally(() => {
    inflightFeed.delete(cacheKey);
  });

  inflightFeed.set(cacheKey, job);
  return job;
}

export async function getSportsEvent(id: string, bypassCache = false): Promise<SportsMatch> {
  const cleanId = id.trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(cleanId)) {
    throw new Error('Invalid match id.');
  }

  const cached = eventCache.get(cleanId);
  if (!bypassCache && cached && Date.now() - cached.fetchedAt < EVENT_TTL_MS) {
    return cached.data;
  }

  try {
    const raw = await fetchAxisSportsJson<{ item?: Record<string, unknown> }>(
      `/api/sports/events/${encodeURIComponent(cleanId)}`
    );
    if (!raw.item) {
      throw new Error('Match not found.');
    }

    const normalized = normalizeMatch(raw.item);
    eventCache.set(cleanId, { data: normalized, fetchedAt: Date.now() });
    return normalized;
  } catch (err) {
    if (cached) {
      return cached.data;
    }
    throw err;
  }
}
