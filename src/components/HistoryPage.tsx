import { ArrowLeft, History, Info, Play, Trash2 } from 'lucide-react';
import { useEffect } from 'react';
import type { WatchHistoryEntry } from '../hooks/useWatchHistory';
import type { Movie } from '../types/movie';
import { MoviePoster } from './MoviePoster';

interface HistoryPageProps {
  history: WatchHistoryEntry[];
  onBack: () => void;
  onResumeEntry: (entry: WatchHistoryEntry) => void;
  onSelectMovie: (movie: Movie) => void;
  onRemove: (movieId: string) => void;
  onClearAll: () => void;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatUpdatedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function HistoryPage({
  history,
  onBack,
  onResumeEntry,
  onSelectMovie,
  onRemove,
  onClearAll,
}: HistoryPageProps) {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  return (
    <div className="mx-auto min-h-[75vh] max-w-[1440px] px-4 py-8 sm:px-6 sm:py-10 lg:px-10 lg:py-12">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#F6F2EC]/12 bg-[#131115] px-4 py-2 text-xs font-medium text-[#D6CFC7] transition-colors hover:border-[#F6F2EC]/30 hover:text-[#F6F2EC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Home</span>
          </button>

          <div className="space-y-1">
            <p className="text-xs font-medium text-[#FF6B57]">Continue Watching</p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F6F2EC] sm:text-4xl">
              Watch History
            </h1>
          </div>
        </div>

        {history.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex min-h-[42px] items-center rounded-lg border border-[#F6F2EC]/15 bg-[#131115] px-4 py-2 text-xs font-medium text-[#D6CFC7] transition-colors hover:border-[#FF6B57]/50 hover:text-[#F6F2EC] whitespace-nowrap cursor-pointer"
          >
            Clear Watch History
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#F6F2EC]/10 bg-[#131115] px-6 py-20 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#F6F2EC]/10 bg-[#1A171D] text-[#FF6B57]">
            <History className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="font-display text-xl font-semibold text-[#F6F2EC]">
            No watch history yet
          </p>
          <p className="mt-2 max-w-md text-sm text-[#B3ACA3]">
            Movies and series episodes you watch will appear here so you can resume right where you left off.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="mt-6 inline-flex min-h-[44px] items-center rounded-lg bg-[#FF6B57] px-5 py-2.5 text-sm font-semibold text-[#0B0A0C] transition-colors hover:bg-[#FF806E] cursor-pointer"
          >
            Explore Movies &amp; Series
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {history.map((entry) => {
            const { movie, episode, progressSeconds, durationSeconds } = entry;
            const primaryGenre = movie.genres[0] ?? 'Feature';
            const percent =
              durationSeconds > 0
                ? Math.min(100, Math.max(4, Math.round((progressSeconds / durationSeconds) * 100)))
                : progressSeconds > 0
                ? 25
                : 0;
            const hasResumePoint = progressSeconds >= 5;

            return (
              <article
                key={entry.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[#F6F2EC]/10 bg-[#131115] p-4"
              >
                <div className="flex items-start gap-4">
                  <button
                    type="button"
                    onClick={() => onResumeEntry(entry)}
                    aria-label={`Resume ${movie.title}`}
                    className="h-28 w-20 shrink-0 overflow-hidden rounded-xl border border-[#F6F2EC]/10 bg-[#1A171D] cursor-pointer"
                  >
                    <MoviePoster
                      posterUrl={movie.posterUrl}
                      title={movie.title}
                      subtitle={movie.vjName ?? movie.durationOrSeasons}
                      genre={primaryGenre}
                    />
                  </button>

                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectMovie(movie)}
                        className="block min-w-0 text-left font-display text-base font-semibold text-[#F6F2EC] hover:text-[#FF6B57] truncate cursor-pointer"
                      >
                        {movie.title}
                      </button>
                      <span className="shrink-0 text-[11px] text-[#8B8379]">
                        {formatUpdatedAt(entry.updatedAt)}
                      </span>
                    </div>

                    <p className="text-xs text-[#B3ACA3] truncate">
                      {primaryGenre} · {movie.type === 'series' ? 'Series' : 'Movie'}
                    </p>

                    {episode && (
                      <p className="font-mono text-[11px] font-medium text-[#FF6B57] truncate tabular-nums">
                        S{String(episode.seasonNumber).padStart(2, '0')} E
                        {String(episode.episodeNumber).padStart(2, '0')} · {episode.title}
                      </p>
                    )}

                    <p className="mt-0.5 font-mono text-[11px] text-[#B3ACA3] tabular-nums">
                      {hasResumePoint
                        ? durationSeconds > 0
                          ? `Paused at ${formatClock(progressSeconds)} / ${formatClock(durationSeconds)}`
                          : `Paused at ${formatClock(progressSeconds)}`
                        : 'Started watching'}
                    </p>

                    {percent > 0 && (
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#1A171D]">
                        <div
                          className="h-full rounded-full bg-[#FF6B57]"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F6F2EC]/10 pt-3">
                  <button
                    type="button"
                    onClick={() => onResumeEntry(entry)}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#FF6B57] px-3.5 py-1.5 text-xs font-semibold text-[#0B0A0C] transition-colors hover:bg-[#FF806E] cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>{hasResumePoint ? `Resume (${formatClock(progressSeconds)})` : 'Watch Again'}</span>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectMovie(movie)}
                      aria-label={`Details for ${movie.title}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#F6F2EC]/12 bg-[#1A171D] text-[#D6CFC7] hover:text-[#F6F2EC] cursor-pointer"
                    >
                      <Info className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(entry.id)}
                      aria-label={`Remove ${movie.title} from watch history`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#F6F2EC]/12 bg-[#1A171D] text-[#8B8379] hover:text-[#FF6B57] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
