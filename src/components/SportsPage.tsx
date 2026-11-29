import { ArrowLeft, Calendar, Film, Play, Radio, RotateCcw, Trophy } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchSportsFeed, fetchSportsLeagues } from '../services/sportsApi';
import type { SportsClip, SportsFeedResponse, SportsLeague, SportsMatch, SportsTab } from '../types/sports';
import { SelectDropdown, type SelectOption } from './SelectDropdown';
import { SportsStreamPlayer } from './SportsStreamPlayer';

interface SportsPageProps {
  initialMatch?: SportsMatch | null;
  onBack: () => void;
}

const SPORTS_TABS: Array<{ id: SportsTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'live', label: 'Live' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'fixtures', label: 'Fixtures' },
  { id: 'replays', label: 'Replays' },
  { id: 'highlights', label: 'Highlights' },
];

function TeamLogo({ name, abbr, logo }: { name: string; abbr: string; logo: string | null }) {
  const [failed, setFailed] = useState(false);

  if (!logo || failed) {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#F6F2EC]/12 bg-[#1A171D] font-mono text-xs font-semibold text-[#D6CFC7]">
        {abbr.slice(0, 3)}
      </div>
    );
  }

  return (
    <img
      src={logo}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-10 w-10 shrink-0 rounded-lg border border-[#F6F2EC]/10 bg-[#1A171D] object-contain p-1"
    />
  );
}

function formatKickoff(iso: string): string {
  if (!iso) return 'TBA';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'TBA';
  return date.toLocaleString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function MatchCard({
  match,
  activeTab,
  onWatchLive,
  onWatchClip,
}: {
  match: SportsMatch;
  activeTab: SportsTab;
  onWatchLive: (match: SportsMatch) => void;
  onWatchClip: (match: SportsMatch, clip: SportsClip) => void;
}) {
  const isLive = match.status === 'live';
  const hasReplay = match.replay.length > 0;
  const hasHighlights = match.highlights.length > 0;

  return (
    <article className="flex flex-col justify-between gap-4 rounded-2xl border border-[#F6F2EC]/12 bg-[#131115] p-5 transition-colors hover:border-[#F6F2EC]/25">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-medium text-[#B3ACA3] truncate">
            {match.league}
            {match.round ? ` · ${match.round}` : ''}
          </p>

          {isLive ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-rose-600/20 px-2 py-0.5 text-[11px] font-semibold text-rose-400">
              <Radio className="h-3 w-3" aria-hidden="true" />
              <span>LIVE{match.timeDesc ? ` · ${match.timeDesc}` : ''}</span>
            </span>
          ) : (
            <span className="shrink-0 text-[11px] font-medium capitalize text-[#8B8379]">
              {match.status === 'scheduled' ? 'Upcoming' : match.status}
            </span>
          )}
        </div>

        {/* Teams & Scoreline */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <TeamLogo
                name={match.teams.home.name}
                abbr={match.teams.home.abbreviation}
                logo={match.teams.home.logo}
              />
              <span className="text-sm font-semibold text-[#F6F2EC] truncate">
                {match.teams.home.name}
              </span>
            </div>
            <span className="font-mono text-base font-bold text-[#F6F2EC] tabular-nums shrink-0">
              {match.teams.home.score !== null ? match.teams.home.score : '—'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <TeamLogo
                name={match.teams.away.name}
                abbr={match.teams.away.abbreviation}
                logo={match.teams.away.logo}
              />
              <span className="text-sm font-semibold text-[#F6F2EC] truncate">
                {match.teams.away.name}
              </span>
            </div>
            <span className="font-mono text-base font-bold text-[#F6F2EC] tabular-nums shrink-0">
              {match.teams.away.score !== null ? match.teams.away.score : '—'}
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#F6F2EC]/10 pt-3.5">
        <span className="inline-flex items-center gap-1.5 text-xs text-[#8B8379] tabular-nums">
          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{formatKickoff(match.startTime)}</span>
        </span>

        <div className="flex flex-wrap items-center gap-2">
          {isLive && match.liveStream.available && (
            <button
              type="button"
              onClick={() => onWatchLive(match)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#FF6B57] px-3.5 py-1.5 text-xs font-semibold text-[#0B0A0C] transition-colors hover:bg-[#FF806E] whitespace-nowrap cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>Watch Live</span>
            </button>
          )}

          {hasReplay && activeTab !== 'highlights' && (
            <button
              type="button"
              onClick={() => onWatchClip(match, match.replay[0])}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#F6F2EC]/15 bg-[#1A171D] px-3.5 py-1.5 text-xs font-medium text-[#F6F2EC] transition-colors hover:border-[#F6F2EC]/35 whitespace-nowrap cursor-pointer"
            >
              <Film className="h-3.5 w-3.5 text-[#FF6B57]" aria-hidden="true" />
              <span>Replay</span>
            </button>
          )}

          {hasHighlights && activeTab !== 'replays' && (
            <button
              type="button"
              onClick={() => onWatchClip(match, match.highlights[0])}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#F6F2EC]/15 bg-[#1A171D] px-3.5 py-1.5 text-xs font-medium text-[#F6F2EC] transition-colors hover:border-[#F6F2EC]/35 whitespace-nowrap cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 text-[#FF6B57]" aria-hidden="true" />
              <span>Highlights</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function SportsPage({ initialMatch = null, onBack }: SportsPageProps) {
  const [activeTab, setActiveTab] = useState<SportsTab>('all');
  const [selectedLeague, setSelectedLeague] = useState<string>('all');
  const [leagues, setLeagues] = useState<SportsLeague[]>([]);
  const [feed, setFeed] = useState<SportsFeedResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const leaguesLoadedRef = useRef<boolean>(false);

  const [watchingMatch, setWatchingMatch] = useState<SportsMatch | null>(initialMatch);
  const [watchingClip, setWatchingClip] = useState<SportsClip | null>(null);

  useEffect(() => {
    setWatchingMatch(initialMatch);
    setWatchingClip(null);
  }, [initialMatch]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    const controller = new AbortController();
    fetchSportsLeagues(controller.signal)
      .then((items) => {
        if (items.length > 0) leaguesLoadedRef.current = true;
        setLeagues(items);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const loadFeed = useCallback(
    async (leagueId: string, silent = false) => {
      if (!silent) {
        setIsLoading(true);
        setError(null);
      }
      try {
        const nextFeed = await fetchSportsFeed(leagueId);
        setFeed(nextFeed);
        setError(null);
        if (!leaguesLoadedRef.current) {
          fetchSportsLeagues()
            .then((items) => {
              if (items.length > 0) {
                leaguesLoadedRef.current = true;
                setLeagues(items);
              }
            })
            .catch(() => {});
        }
      } catch (err) {
        if (!silent) {
          setError((err as Error).message || 'Unable to load sports matches.');
        }
      } finally {
        if (!silent) setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadFeed(selectedLeague, false);
  }, [selectedLeague, loadFeed]);

  useEffect(() => {
    if (!feed?.degraded || watchingMatch) return;
    const timer = window.setTimeout(() => {
      void loadFeed(selectedLeague, true);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [feed?.degraded, selectedLeague, watchingMatch, loadFeed]);

  // Silent 45s live refresh while matches are live and page is visible
  useEffect(() => {
    if (watchingMatch) return;
    const hasLive = (feed?.live.length ?? 0) > 0;
    if (!hasLive) return;

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadFeed(selectedLeague, true);
      }
    }, 45_000);

    return () => window.clearInterval(interval);
  }, [feed?.live.length, selectedLeague, watchingMatch, loadFeed]);

  const leagueOptions: ReadonlyArray<SelectOption> = useMemo(
    () => [
      { value: 'all', label: 'All Leagues' },
      ...leagues.map((l) => ({ value: l.id, label: l.name })),
    ],
    [leagues]
  );

  const visibleMatches: SportsMatch[] = useMemo(() => {
    if (!feed) return [];
    switch (activeTab) {
      case 'live':
        return feed.live;
      case 'upcoming':
        return feed.upcoming;
      case 'fixtures':
        return feed.fixtures;
      case 'replays':
        return feed.replays;
      case 'highlights':
        return feed.highlights;
      case 'all':
      default:
        return feed.all;
    }
  }, [feed, activeTab]);

  if (watchingMatch) {
    return (
      <SportsStreamPlayer
        match={watchingMatch}
        initialClip={watchingClip}
        onBack={() => {
          setWatchingMatch(null);
          setWatchingClip(null);
        }}
      />
    );
  }

  return (
    <div className="mx-auto min-h-[75vh] max-w-[1440px] px-6 py-10 lg:px-10 lg:py-12">
      <div className="mb-8 space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#F6F2EC]/12 bg-[#131115] px-4 py-2 text-xs font-medium text-[#D6CFC7] transition-colors hover:border-[#F6F2EC]/30 hover:text-[#F6F2EC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Home</span>
        </button>

        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#FF6B57]">Live Broadcasts &amp; Fixtures</p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F6F2EC] sm:text-4xl">
              Live Sports Arena
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-[#B3ACA3] whitespace-nowrap">League</span>
            <SelectDropdown
              id="sports-league-filter"
              ariaLabel="Choose league"
              value={selectedLeague}
              options={leagueOptions}
              onChange={setSelectedLeague}
              triggerClassName="min-w-[210px]"
            />
          </div>
        </div>

        {/* Status Tabs: All, Live, Upcoming, Fixtures, Replays, Highlights */}
        <div
          role="tablist"
          aria-label="Sports categories"
          className="cinema-rail-scroll flex items-center gap-2 overflow-x-auto pb-1"
        >
          {SPORTS_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const count =
              feed && tab.id === 'live'
                ? feed.live.length
                : feed && tab.id === 'upcoming'
                ? feed.upcoming.length
                : undefined;

            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] ${
                  isActive
                    ? 'bg-[#FF6B57] text-[#0B0A0C]'
                    : 'border border-[#F6F2EC]/12 bg-[#131115] text-[#D6CFC7] hover:border-[#F6F2EC]/25 hover:text-[#F6F2EC]'
                }`}
              >
                <span>{tab.label}</span>
                {count !== undefined && count > 0 && (
                  <span className="font-mono text-[11px] tabular-nums">({count})</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Quick Popular League Chips */}
        {leagues.length > 0 && (
          <div className="cinema-rail-scroll flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedLeague('all')}
              className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedLeague === 'all'
                  ? 'bg-[#F6F2EC]/15 text-[#F6F2EC]'
                  : 'text-[#8B8379] hover:text-[#D6CFC7]'
              }`}
            >
              All Leagues
            </button>
            {leagues.slice(0, 12).map((league) => (
              <button
                key={league.id}
                type="button"
                onClick={() => setSelectedLeague(league.id)}
                className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedLeague === league.id
                    ? 'bg-[#F6F2EC]/15 text-[#F6F2EC]'
                    : 'text-[#8B8379] hover:text-[#D6CFC7]'
                }`}
              >
                {league.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-44 animate-pulse rounded-2xl border border-[#F6F2EC]/8 bg-[#131115]"
            />
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#F6F2EC]/12 bg-[#131115] px-6 py-16 text-center">
          <p className="font-display text-xl font-semibold text-[#F6F2EC]">
            Unable to load matches
          </p>
          <p className="mt-2 max-w-md text-sm text-[#B3ACA3]">{error}</p>
          <button
            type="button"
            onClick={() => loadFeed(selectedLeague, false)}
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#FF6B57] px-5 py-2.5 text-sm font-semibold text-[#0B0A0C] hover:bg-[#FF806E] cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : visibleMatches.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#F6F2EC]/12 bg-[#131115] px-6 py-16 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#F6F2EC]/10 bg-[#1A171D] text-[#FF6B57]">
            <Trophy className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="font-display text-xl font-semibold text-[#F6F2EC]">
            No matches in this view right now
          </p>
          <p className="mt-2 max-w-md text-sm text-[#B3ACA3]">
            Switch to All matches or choose a different league to see upcoming fixtures and live broadcasts.
          </p>
          <button
            type="button"
            onClick={() => {
              setActiveTab('all');
              setSelectedLeague('all');
            }}
            className="mt-6 inline-flex min-h-[44px] items-center rounded-lg border border-[#F6F2EC]/15 bg-[#1A171D] px-5 py-2.5 text-sm font-medium text-[#F6F2EC] hover:border-[#F6F2EC]/30 cursor-pointer"
          >
            Show All Matches
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleMatches.map((match) => (
            <MatchCard
              key={match.id}
              match={match}
              activeTab={activeTab}
              onWatchLive={(m) => {
                setWatchingClip(null);
                setWatchingMatch(m);
              }}
              onWatchClip={(m, clip) => {
                setWatchingClip(clip);
                setWatchingMatch(m);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
