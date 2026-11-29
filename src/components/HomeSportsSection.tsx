import { Calendar, ChevronLeft, ChevronRight, Play, Radio, Trophy } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchSportsFeed } from '../services/sportsApi';
import type { SportsFeedResponse, SportsMatch } from '../types/sports';

interface HomeSportsSectionProps {
  onOpenMatch: (match: SportsMatch) => void;
  onOpenSportsScreen: () => void;
}

function CompactTeamLogo({
  name,
  abbr,
  logo,
}: {
  name: string;
  abbr: string;
  logo: string | null;
}) {
  const [failed, setFailed] = useState(false);

  if (!logo || failed) {
    return (
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#F6F2EC]/12 bg-[#1A171D] font-mono text-[10px] font-semibold text-[#D6CFC7]">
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
      className="h-8 w-8 shrink-0 rounded-lg border border-[#F6F2EC]/10 bg-[#1A171D] object-contain p-1"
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

export function HomeSportsSection({
  onOpenMatch,
  onOpenSportsScreen,
}: HomeSportsSectionProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [feed, setFeed] = useState<SportsFeedResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadSports = useCallback(async () => {
    try {
      const next = await fetchSportsFeed();
      setFeed(next);
    } catch {
      // Fail gracefully without disrupting the movie home screen
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSports();
  }, [loadSports]);

  useEffect(() => {
    if (!feed?.degraded) return;
    const retryTimer = window.setTimeout(() => {
      void loadSports();
    }, 3500);
    return () => window.clearTimeout(retryTimer);
  }, [feed?.degraded, loadSports]);

  useEffect(() => {
    const hasLive = (feed?.live.length ?? 0) > 0;
    if (!hasLive) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadSports();
      }
    }, 45_000);
    return () => window.clearInterval(interval);
  }, [feed?.live.length, loadSports]);

  const scrollByAmount = (direction: 'left' | 'right') => {
    const node = scrollRef.current;
    if (!node) return;
    const distance = Math.max(300, node.clientWidth * 0.78);
    node.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
  };

  const hasLiveMatches = (feed?.live.length ?? 0) > 0;
  const matches: SportsMatch[] = hasLiveMatches
    ? (feed?.live ?? []).slice(0, 16)
    : (feed?.upcoming ?? []).slice(0, 16);

  if (!isLoading && matches.length === 0) {
    return null;
  }

  const sectionTitle = hasLiveMatches ? 'Live Matches Now' : 'Upcoming Matches';
  const sectionSubtitle = hasLiveMatches
    ? 'Live broadcasts streaming now in the Sports Arena'
    : 'Scheduled fixtures kicking off soon in the Sports Arena';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            {hasLiveMatches ? (
              <Radio className="h-4 w-4 text-rose-400" aria-hidden="true" />
            ) : (
              <Trophy className="h-4 w-4 text-[#FF6B57]" aria-hidden="true" />
            )}
            <h2 className="font-display text-xl font-semibold tracking-tight text-[#F6F2EC] sm:text-2xl">
              {sectionTitle}
            </h2>
          </div>
          <p className="text-xs text-[#B3ACA3]">{sectionSubtitle}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSportsScreen}
            className="inline-flex min-h-[38px] items-center rounded-lg border border-[#F6F2EC]/12 bg-[#131115] px-3.5 py-1.5 text-xs font-semibold text-[#F6F2EC] transition-colors hover:border-[#FF6B57]/60 hover:bg-[#1A171D] whitespace-nowrap cursor-pointer"
          >
            All Sports
          </button>

          <div className="hidden sm:flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollByAmount('left')}
              aria-label={`Scroll ${sectionTitle} left`}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#F6F2EC]/10 bg-[#131115] text-[#D6CFC7] transition-colors hover:border-[#F6F2EC]/25 hover:text-[#F6F2EC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scrollByAmount('right')}
              aria-label={`Scroll ${sectionTitle} right`}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#F6F2EC]/10 bg-[#131115] text-[#D6CFC7] transition-colors hover:border-[#F6F2EC]/25 hover:text-[#F6F2EC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="flex gap-4 overflow-hidden pb-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-44 w-[275px] shrink-0 animate-pulse rounded-2xl border border-[#F6F2EC]/8 bg-[#131115] sm:w-[300px]"
            />
          ))}
        </div>
      ) : (
        <div
          ref={scrollRef}
          className="cinema-rail-scroll flex gap-4 overflow-x-auto pb-3 scroll-smooth"
        >
          {matches.map((match) => {
            const isLive = match.status === 'live';
            return (
              <article
                key={match.id}
                className="flex w-[275px] shrink-0 flex-col justify-between gap-3.5 rounded-2xl border border-[#F6F2EC]/12 bg-[#131115] p-4 transition-colors hover:border-[#F6F2EC]/25 sm:w-[305px]"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#B3ACA3] truncate">
                      {match.league}
                    </span>
                    {isLive ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-rose-600/20 px-2 py-0.5 text-[10px] font-semibold text-rose-400">
                        <Radio className="h-2.5 w-2.5" aria-hidden="true" />
                        <span>LIVE{match.timeDesc ? ` · ${match.timeDesc}` : ''}</span>
                      </span>
                    ) : (
                      <span className="shrink-0 text-[10px] font-medium text-[#8B8379]">
                        Upcoming
                      </span>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CompactTeamLogo
                          name={match.teams.home.name}
                          abbr={match.teams.home.abbreviation}
                          logo={match.teams.home.logo}
                        />
                        <span className="text-xs font-semibold text-[#F6F2EC] truncate">
                          {match.teams.home.name}
                        </span>
                      </div>
                      <span className="font-mono text-sm font-bold text-[#F6F2EC] tabular-nums shrink-0">
                        {match.teams.home.score !== null ? match.teams.home.score : '—'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CompactTeamLogo
                          name={match.teams.away.name}
                          abbr={match.teams.away.abbreviation}
                          logo={match.teams.away.logo}
                        />
                        <span className="text-xs font-semibold text-[#F6F2EC] truncate">
                          {match.teams.away.name}
                        </span>
                      </div>
                      <span className="font-mono text-sm font-bold text-[#F6F2EC] tabular-nums shrink-0">
                        {match.teams.away.score !== null ? match.teams.away.score : '—'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[#F6F2EC]/10 pt-3">
                  <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] text-[#8B8379] truncate tabular-nums">
                    <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{formatKickoff(match.startTime)}</span>
                  </span>

                  {isLive && match.liveStream.available ? (
                    <button
                      type="button"
                      onClick={() => onOpenMatch(match)}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-[#FF6B57] px-3 py-1 text-xs font-semibold text-[#0B0A0C] transition-colors hover:bg-[#FF806E] cursor-pointer"
                    >
                      <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                      <span>Watch Live</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenSportsScreen}
                      className="inline-flex min-h-[34px] shrink-0 items-center rounded-lg border border-[#F6F2EC]/15 bg-[#1A171D] px-3 py-1 text-xs font-medium text-[#F6F2EC] transition-colors hover:border-[#F6F2EC]/30 cursor-pointer"
                    >
                      Fixtures
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
