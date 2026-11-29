import type { SportsFeedResponse, SportsLeague, SportsMatch } from '../types/sports';
import { apiUrl } from './apiConfig';

export async function fetchSportsLeagues(signal?: AbortSignal): Promise<SportsLeague[]> {
  const res = await fetch(apiUrl('/api/sports/leagues'), { signal });
  if (!res.ok) {
    throw new Error('Unable to load leagues.');
  }
  const data = (await res.json()) as { items?: SportsLeague[] };
  return data.items ?? [];
}

export async function fetchSportsFeed(
  leagueId?: string,
  signal?: AbortSignal
): Promise<SportsFeedResponse> {
  const qs = new URLSearchParams();
  if (leagueId && leagueId !== 'all') {
    qs.set('leagueId', leagueId);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(apiUrl(`/api/sports/feed${suffix}`), { signal });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || 'Unable to load sports feed.');
  }
  return (await res.json()) as SportsFeedResponse;
}

export async function fetchSportsEvent(
  matchId: string,
  fresh = false,
  signal?: AbortSignal
): Promise<SportsMatch> {
  const res = await fetch(
    apiUrl(`/api/sports/events/${encodeURIComponent(matchId)}${fresh ? '?fresh=1' : ''}`),
    { signal }
  );
  if (!res.ok) {
    throw new Error('Unable to load match stream.');
  }
  const data = (await res.json()) as { item: SportsMatch };
  return data.item;
}
