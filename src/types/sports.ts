export type SportsTab = 'all' | 'live' | 'upcoming' | 'fixtures' | 'replays' | 'highlights';

export type SportsMatchStatus =
  | 'live'
  | 'scheduled'
  | 'finished'
  | 'postponed'
  | 'cancelled'
  | 'unknown';

export interface SportsLeague {
  id: string;
  name: string;
  localName?: string;
}

export interface SportsTeam {
  id: string;
  name: string;
  abbreviation: string;
  score: number | null;
  logo: string | null;
}

export interface SportsLiveStreamInfo {
  available: boolean;
  format: string | null;
  url: string | null;
  authorized: boolean;
}

export interface SportsClip {
  id: string;
  title: string;
  url: string;
  cover: string | null;
  durationSeconds?: number;
  createdAt?: string;
}

export interface SportsMatch {
  id: string;
  sport: string;
  league: string;
  leagueId: string;
  leagueLogo?: string | null;
  round?: string;
  season?: string;
  teams: {
    home: SportsTeam;
    away: SportsTeam;
  };
  status: SportsMatchStatus;
  timeDesc?: string | null;
  startTime: string;
  endTime?: string | null;
  liveStream: SportsLiveStreamInfo;
  replay: SportsClip[];
  highlights: SportsClip[];
}

export interface SportsFeedResponse {
  all: SportsMatch[];
  live: SportsMatch[];
  upcoming: SportsMatch[];
  fixtures: SportsMatch[];
  replays: SportsMatch[];
  highlights: SportsMatch[];
  fetchedAt: string;
  degraded?: boolean;
}
