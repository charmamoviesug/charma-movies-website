import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Info,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  cancelDownload,
  clearAllDownloads,
  clearCompletedDownloads,
  pauseDownload,
  removeDownload,
  restartDownload,
  resumeDownload,
  type DownloadItem,
} from '../services/downloadManager';
import type { Movie } from '../types/movie';
import { MoviePoster } from './MoviePoster';

interface DownloadsPageProps {
  downloads: DownloadItem[];
  onBack: () => void;
  onSelectMovie: (movie: Movie) => void;
}

type DownloadTab = 'all' | 'active' | 'completed';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDateLabel(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function DownloadsPage({ downloads, onBack, onSelectMovie }: DownloadsPageProps) {
  const [activeTab, setActiveTab] = useState<DownloadTab>('all');

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const counts = useMemo(() => {
    let active = 0;
    let paused = 0;
    let completed = 0;
    for (const item of downloads) {
      if (item.status === 'starting' || item.status === 'downloading' || item.status === 'saving') {
        active += 1;
      } else if (item.status === 'paused' || item.status === 'error') {
        paused += 1;
      } else if (item.status === 'completed') {
        completed += 1;
      }
    }
    return { active, paused, completed };
  }, [downloads]);

  const filteredDownloads = useMemo(() => {
    if (activeTab === 'active') {
      return downloads.filter(
        (d) =>
          d.status === 'starting' ||
          d.status === 'downloading' ||
          d.status === 'saving' ||
          d.status === 'paused' ||
          d.status === 'error'
      );
    }
    if (activeTab === 'completed') {
      return downloads.filter((d) => d.status === 'completed' || d.status === 'cancelled');
    }
    return downloads;
  }, [downloads, activeTab]);

  const hasCompletedOrCancelled = downloads.some(
    (d) => d.status === 'completed' || d.status === 'cancelled'
  );

  const summaryParts = [
    counts.active > 0 ? `${counts.active} downloading` : null,
    counts.paused > 0 ? `${counts.paused} paused` : null,
    counts.completed > 0 ? `${counts.completed} completed` : null,
  ].filter(Boolean);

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
            <p className="text-xs font-medium text-[#FF6B57]">Offline &amp; Saved Files</p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F6F2EC] sm:text-4xl">
              Downloads
            </h1>
            {summaryParts.length > 0 && (
              <p className="text-xs text-[#B3ACA3] tabular-nums">
                {summaryParts.join(' · ')}
              </p>
            )}
          </div>
        </div>

        {downloads.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {hasCompletedOrCancelled && (
              <button
                type="button"
                onClick={clearCompletedDownloads}
                className="inline-flex min-h-[42px] items-center rounded-lg border border-[#F6F2EC]/15 bg-[#131115] px-4 py-2 text-xs font-medium text-[#D6CFC7] transition-colors hover:border-[#F6F2EC]/35 hover:text-[#F6F2EC] whitespace-nowrap cursor-pointer"
              >
                Clear Completed
              </button>
            )}
            <button
              type="button"
              onClick={clearAllDownloads}
              className="inline-flex min-h-[42px] items-center rounded-lg border border-[#F6F2EC]/15 bg-[#131115] px-4 py-2 text-xs font-medium text-[#D6CFC7] transition-colors hover:border-[#FF6B57]/50 hover:text-[#F6F2EC] whitespace-nowrap cursor-pointer"
            >
              Clear All History
            </button>
          </div>
        )}
      </div>

      {downloads.length > 0 && (
        <div className="mb-6 inline-flex items-center gap-1 rounded-xl border border-[#F6F2EC]/10 bg-[#131115] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'all'
                ? 'bg-[#FF6B57] text-[#0B0A0C] font-semibold'
                : 'text-[#B3ACA3] hover:text-[#F6F2EC]'
            }`}
          >
            All ({downloads.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'active'
                ? 'bg-[#FF6B57] text-[#0B0A0C] font-semibold'
                : 'text-[#B3ACA3] hover:text-[#F6F2EC]'
            }`}
          >
            Active &amp; Paused ({counts.active + counts.paused})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('completed')}
            className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'completed'
                ? 'bg-[#FF6B57] text-[#0B0A0C] font-semibold'
                : 'text-[#B3ACA3] hover:text-[#F6F2EC]'
            }`}
          >
            Completed ({counts.completed})
          </button>
        </div>
      )}

      {downloads.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#F6F2EC]/10 bg-[#131115] px-6 py-20 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#F6F2EC]/10 bg-[#1A171D] text-[#FF6B57]">
            <Download className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="font-display text-xl font-semibold text-[#F6F2EC]">No downloads yet</p>
          <p className="mt-2 max-w-md text-sm text-[#B3ACA3]">
            Movies and series episodes you download are saved here. Paused or interrupted downloads stay ready to resume even if you leave or reload the site.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="mt-6 inline-flex min-h-[44px] items-center rounded-lg bg-[#FF6B57] px-5 py-2.5 text-sm font-semibold text-[#0B0A0C] transition-colors hover:bg-[#FF806E] cursor-pointer"
          >
            Explore Movies &amp; Series
          </button>
        </div>
      ) : filteredDownloads.length === 0 ? (
        <div className="rounded-2xl border border-[#F6F2EC]/10 bg-[#131115] px-6 py-14 text-center">
          <p className="text-sm text-[#B3ACA3]">No downloads match this filter right now.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredDownloads.map((item) => {
            const isActive =
              item.status === 'starting' ||
              item.status === 'downloading' ||
              item.status === 'saving';
            const isPaused = item.status === 'paused';
            const isError = item.status === 'error';
            const isCompleted = item.status === 'completed';
            const isResumableState = isPaused || isError;

            const percent =
              item.totalBytes && item.totalBytes > 0
                ? Math.min(100, Math.round((item.loadedBytes / item.totalBytes) * 100))
                : item.loadedBytes > 0 && isActive
                ? null
                : null;

            const showProgressBar = isActive || isPaused || (isError && item.loadedBytes > 0);
            const genreLabel = item.movie?.genres[0] ?? 'Download';
            const dateLabel = formatDateLabel(item.completedAt ?? item.updatedAt ?? item.createdAt);

            const metaLine = [
              item.subtitle,
              item.ext ? item.ext.toUpperCase() : 'MP4',
              item.movie?.type === 'series' ? 'Series' : item.movie ? 'Movie' : null,
            ]
              .filter(Boolean)
              .join(' · ');

            return (
              <article
                key={item.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[#F6F2EC]/10 bg-[#131115] p-4"
              >
                <div className="flex items-start gap-4">
                  <button
                    type="button"
                    disabled={!item.movie}
                    onClick={() => item.movie && onSelectMovie(item.movie)}
                    aria-label={item.movie ? `Open ${item.title}` : item.title}
                    className={`h-28 w-20 shrink-0 overflow-hidden rounded-xl border border-[#F6F2EC]/10 bg-[#1A171D] ${
                      item.movie ? 'cursor-pointer' : 'cursor-default'
                    }`}
                  >
                    <MoviePoster
                      posterUrl={item.posterUrl ?? item.movie?.posterUrl ?? null}
                      title={item.title}
                      subtitle={item.subtitle ?? item.filename}
                      genre={genreLabel}
                    />
                  </button>

                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex items-start justify-between gap-2">
                      {item.movie ? (
                        <button
                          type="button"
                          onClick={() => item.movie && onSelectMovie(item.movie)}
                          className="block min-w-0 text-left font-display text-base font-semibold text-[#F6F2EC] hover:text-[#FF6B57] truncate cursor-pointer"
                        >
                          {item.title}
                        </button>
                      ) : (
                        <h2 className="min-w-0 font-display text-base font-semibold text-[#F6F2EC] truncate">
                          {item.title}
                        </h2>
                      )}
                      {dateLabel && (
                        <span className="shrink-0 text-[11px] text-[#8B8379] tabular-nums">
                          {dateLabel}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[#B3ACA3] truncate">{metaLine}</p>
                    <p className="truncate font-mono text-[11px] text-[#8B8379]">{item.filename}</p>

                    <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                      {isCompleted && (
                        <CheckCircle2
                          className="h-3.5 w-3.5 shrink-0 text-emerald-400"
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={
                          isCompleted
                            ? 'text-emerald-400'
                            : isPaused
                            ? 'text-amber-300'
                            : isError
                            ? 'text-[#FF6B57]'
                            : 'text-[#D6CFC7]'
                        }
                      >
                        {item.status === 'starting' && 'Connecting to stream…'}
                        {item.status === 'downloading' &&
                          (item.totalBytes
                            ? `${formatBytes(item.loadedBytes)} / ${formatBytes(
                                item.totalBytes
                              )} (${percent}%)`
                            : `${formatBytes(item.loadedBytes)} downloaded`)}
                        {item.status === 'saving' && 'Finalizing file save…'}
                        {item.status === 'paused' &&
                          (item.loadedBytes > 0
                            ? item.totalBytes
                              ? `Paused · ${formatBytes(item.loadedBytes)} / ${formatBytes(
                                  item.totalBytes
                                )} (${percent}%)`
                              : `Paused · ${formatBytes(item.loadedBytes)} saved`
                            : 'Paused · Ready to resume')}
                        {item.status === 'completed' &&
                          `Completed · ${formatBytes(item.totalBytes ?? item.loadedBytes)}`}
                        {item.status === 'cancelled' && 'Cancelled'}
                        {item.status === 'error' &&
                          (item.loadedBytes > 0
                            ? `${item.error || 'Interrupted'} · ${formatBytes(
                                item.loadedBytes
                              )} saved`
                            : item.error || 'Download interrupted')}
                      </span>
                    </div>

                    {showProgressBar && (
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#1A171D]">
                        <div
                          className={`h-full rounded-full transition-all duration-200 ${
                            isPaused || isError ? 'bg-amber-400' : 'bg-[#FF6B57]'
                          } ${percent === null && isActive ? 'w-1/3 animate-pulse' : ''}`}
                          style={
                            percent !== null
                              ? { width: `${Math.max(4, percent)}%` }
                              : isPaused && item.loadedBytes > 0
                              ? { width: '28%' }
                              : undefined
                          }
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F6F2EC]/10 pt-3">
                  {isActive && (
                    <div className="flex flex-1 items-center gap-2">
                      {item.supportsPauseResume && item.status !== 'saving' && (
                        <button
                          type="button"
                          onClick={() => pauseDownload(item.id)}
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#F6F2EC]/15 bg-[#1A171D] px-3 py-1.5 text-xs font-medium text-[#F6F2EC] transition-colors hover:border-[#F6F2EC]/35 hover:bg-[#242029] whitespace-nowrap cursor-pointer"
                        >
                          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Pause</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => cancelDownload(item.id)}
                        className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#F6F2EC]/12 bg-[#1A171D] px-3 py-1.5 text-xs font-medium text-[#D6CFC7] transition-colors hover:border-[#FF6B57]/50 hover:text-[#FF6B57] whitespace-nowrap cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  )}

                  {isResumableState && (
                    <div className="flex flex-1 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void resumeDownload(item.id)}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#FF6B57] px-3.5 py-1.5 text-xs font-semibold text-[#0B0A0C] transition-colors hover:bg-[#FF806E] whitespace-nowrap cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        <span>
                          {item.loadedBytes > 0
                            ? `Resume (${formatBytes(item.loadedBytes)})`
                            : 'Resume'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void restartDownload(item.id)}
                        aria-label={`Restart ${item.title}`}
                        title="Restart from beginning"
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#F6F2EC]/12 bg-[#1A171D] text-[#D6CFC7] hover:text-[#F6F2EC] cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  {!isActive && !isResumableState && (
                    <button
                      type="button"
                      onClick={() => void restartDownload(item.id)}
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#F6F2EC]/15 bg-[#1A171D] px-3.5 py-1.5 text-xs font-semibold text-[#F6F2EC] transition-colors hover:border-[#FF6B57] hover:text-[#FF6B57] whitespace-nowrap cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Download Again</span>
                    </button>
                  )}

                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.movie && (
                      <button
                        type="button"
                        onClick={() => item.movie && onSelectMovie(item.movie)}
                        aria-label={`Details for ${item.title}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#F6F2EC]/12 bg-[#1A171D] text-[#D6CFC7] hover:text-[#F6F2EC] cursor-pointer"
                      >
                        <Info className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeDownload(item.id)}
                      aria-label={`Remove ${item.title} from downloads`}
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
