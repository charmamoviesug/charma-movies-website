import {
  ArrowLeft,
  Bookmark,
  Download,
  Film,
  Flag,
  Loader2,
  Play,
  Share2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useMovieDetails } from '../hooks/useMovieDetails';
import { resolveStreamForTitle, triggerFileDownload } from '../services/movieApi';
import type { EpisodeItem, Movie, StreamQualityOption, SubtitleTrack } from '../types/movie';
import { MoviePoster } from './MoviePoster';

export interface PlayerLaunchPayload {
  movie: Movie;
  episode?: EpisodeItem | null;
  streamUrl?: string | null;
  downloadUrl?: string | null;
  qualities?: StreamQualityOption[];
  captions?: SubtitleTrack[];
  initialTimeSeconds?: number;
}

interface MovieDetailPageProps {
  movie: Movie;
  isSaved: (id: string) => boolean;
  onBack: () => void;
  onSelectMovie: (movie: Movie) => void;
  onToggleSave: (movie: Movie) => void;
  onOpenPlayer: (payload: PlayerLaunchPayload) => void;
  onRequestDownload: (
    movie: Movie,
    episode?: EpisodeItem,
    preloadedQualities?: StreamQualityOption[]
  ) => void;
  onOpenTrailer: (movie: Movie) => void;
  onOpenShare: (movie: Movie) => void;
  onOpenReport: (movie: Movie) => void;
}

function formatEpisodeHeading(ep: EpisodeItem): string {
  const num = ep.episodeNumber;
  const trimmedTitle = ep.title.trim();
  const genericPattern = new RegExp(`^episode\\s*0*${num}$`, 'i');
  if (!trimmedTitle || genericPattern.test(trimmedTitle)) {
    return `Episode ${num}`;
  }
  return `Episode ${num} — ${trimmedTitle}`;
}

export function MovieDetailPage({
  movie: initialMovie,
  isSaved,
  onBack,
  onSelectMovie,
  onToggleSave,
  onOpenPlayer,
  onRequestDownload,
  onOpenTrailer,
  onOpenShare,
  onOpenReport,
}: MovieDetailPageProps) {
  const {
    movie,
    isLoadingDetails,
    episodes,
    activeSeason,
    isLoadingSeason,
    selectSeason,
  } = useMovieDetails(initialMovie);

  const [selectedEpisode, setSelectedEpisode] = useState<EpisodeItem | null>(null);
  const [selectedVjUrl, setSelectedVjUrl] = useState<string | null>(null);
  const [isResolvingAction, setIsResolvingAction] = useState<boolean>(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    setSelectedEpisode(null);
    setSelectedVjUrl(initialMovie.videoUrl ?? initialMovie.vjStreams?.[0]?.videoUrl ?? null);
  }, [initialMovie]);

  const activeMovie = movie ?? initialMovie;
  const isResumableYoCinema =
    activeMovie.sourceKind === 'amd2' || activeMovie.id.startsWith('yc_');
  const isNonTranslated = activeMovie.isTranslated === false;
  const saved = isSaved(activeMovie.id);

  const seasonNumbers = useMemo(() => {
    const count = activeMovie.seasonsCount ?? (episodes.length > 0 ? 1 : 0);
    return Array.from({ length: Math.max(0, count) }, (_, idx) => idx + 1);
  }, [activeMovie.seasonsCount, episodes.length]);

  const primaryGenre =
    activeMovie.genres.join(' · ') || (activeMovie.type === 'series' ? 'Series' : 'Feature');

  const activeStreamCandidate =
    selectedEpisode?.videoUrl ||
    selectedVjUrl ||
    activeMovie.videoUrl ||
    activeMovie.vjStreams?.[0]?.videoUrl ||
    null;

  const activeDownloadCandidate =
    selectedEpisode?.downloadUrl ||
    selectedEpisode?.videoUrl ||
    selectedVjUrl ||
    activeMovie.downloadUrl ||
    activeMovie.videoUrl ||
    activeMovie.vjStreams?.[0]?.videoUrl ||
    null;

  const downloadFilenameBase = selectedEpisode
    ? `${activeMovie.title}_S${selectedEpisode.seasonNumber}_E${selectedEpisode.episodeNumber}`
    : activeMovie.title;

  const launchPlayer = (ep?: EpisodeItem | null, overrideUrl?: string | null) => {
    onOpenPlayer({
      movie: activeMovie,
      episode: ep ?? null,
      streamUrl: overrideUrl ?? ep?.videoUrl ?? activeStreamCandidate,
      downloadUrl: overrideUrl ?? ep?.downloadUrl ?? ep?.videoUrl ?? activeDownloadCandidate,
      qualities: activeMovie.qualities,
      captions: activeMovie.captions,
    });
  };

  const handleMainWatch = async () => {
    if (selectedEpisode) {
      await handlePlayEpisode(selectedEpisode);
      return;
    }
    if (activeStreamCandidate) {
      launchPlayer(null, activeStreamCandidate);
      return;
    }
    setIsResolvingAction(true);
    try {
      const resolved = await resolveStreamForTitle({
        id: activeMovie.id,
        type: activeMovie.type,
        detailPath: activeMovie.detailPath,
        season: activeMovie.type === 'series' ? activeSeason : undefined,
        episode: activeMovie.type === 'series' ? 1 : undefined,
      });
      onOpenPlayer({
        movie: activeMovie,
        episode: activeMovie.type === 'series' ? episodes[0] ?? null : null,
        streamUrl: resolved.streamUrl,
        downloadUrl: resolved.downloadUrl ?? resolved.streamUrl,
        qualities: resolved.qualities,
        captions: resolved.captions,
      });
    } finally {
      setIsResolvingAction(false);
    }
  };

  const handleMainDownload = async () => {
    if (isNonTranslated) {
      const targetEp =
        selectedEpisode ??
        (activeMovie.type === 'series' ? episodes[0] : undefined);
      onRequestDownload(
        activeMovie,
        targetEp,
        targetEp ? undefined : activeMovie.qualities
      );
      return;
    }

    if (selectedEpisode) {
      await handleDownloadEpisode(selectedEpisode);
      return;
    }

    if (activeDownloadCandidate) {
      triggerFileDownload(activeDownloadCandidate, downloadFilenameBase, {
        resumable: isResumableYoCinema,
        movie: activeMovie,
        subtitle: activeMovie.vjName ?? activeMovie.quality,
        sourceMeta: {
          movieId: activeMovie.id,
          type: activeMovie.type,
          detailPath: activeMovie.detailPath,
          season: activeMovie.type === 'series' ? activeSeason : undefined,
          episode: activeMovie.type === 'series' ? 1 : undefined,
        },
      });
      return;
    }

    setIsResolvingAction(true);
    try {
      const resolved = await resolveStreamForTitle({
        id: activeMovie.id,
        type: activeMovie.type,
        detailPath: activeMovie.detailPath,
        season: activeMovie.type === 'series' ? activeSeason : undefined,
        episode: activeMovie.type === 'series' ? 1 : undefined,
      });
      const target = resolved.downloadUrl ?? resolved.streamUrl;
      if (target) {
        triggerFileDownload(target, downloadFilenameBase, {
          resumable: isResumableYoCinema,
          movie: activeMovie,
          subtitle: activeMovie.vjName ?? activeMovie.quality,
          sourceMeta: {
            movieId: activeMovie.id,
            type: activeMovie.type,
            detailPath: activeMovie.detailPath,
            season: activeMovie.type === 'series' ? activeSeason : undefined,
            episode: activeMovie.type === 'series' ? 1 : undefined,
          },
        });
      }
    } finally {
      setIsResolvingAction(false);
    }
  };

  const handlePlayEpisode = async (ep: EpisodeItem) => {
    setSelectedEpisode(ep);
    if (ep.videoUrl) {
      launchPlayer(ep, ep.videoUrl);
      return;
    }
    setIsResolvingAction(true);
    try {
      const resolved = await resolveStreamForTitle({
        id: activeMovie.id,
        type: 'series',
        detailPath: activeMovie.detailPath,
        season: ep.seasonNumber,
        episode: ep.episodeNumber,
      });
      onOpenPlayer({
        movie: activeMovie,
        episode: ep,
        streamUrl: resolved.streamUrl,
        downloadUrl: resolved.downloadUrl ?? resolved.streamUrl,
        qualities: resolved.qualities,
        captions: resolved.captions,
      });
    } finally {
      setIsResolvingAction(false);
    }
  };

  const handleDownloadEpisode = async (ep: EpisodeItem) => {
    setSelectedEpisode(ep);
    if (isNonTranslated) {
      onRequestDownload(activeMovie, ep);
      return;
    }

    const filename = `${activeMovie.title}_S${ep.seasonNumber}_E${ep.episodeNumber}`;
    const epSubtitle = `S${String(ep.seasonNumber).padStart(2, '0')} E${String(
      ep.episodeNumber
    ).padStart(2, '0')}`;
    const epSourceMeta = {
      movieId: activeMovie.id,
      type: 'series' as const,
      detailPath: activeMovie.detailPath,
      season: ep.seasonNumber,
      episode: ep.episodeNumber,
    };

    if (ep.downloadUrl || ep.videoUrl) {
      triggerFileDownload(ep.downloadUrl ?? ep.videoUrl, filename, {
        resumable: isResumableYoCinema,
        movie: activeMovie,
        subtitle: epSubtitle,
        sourceMeta: epSourceMeta,
      });
      return;
    }

    setIsResolvingAction(true);
    try {
      const resolved = await resolveStreamForTitle({
        id: activeMovie.id,
        type: 'series',
        detailPath: activeMovie.detailPath,
        season: ep.seasonNumber,
        episode: ep.episodeNumber,
      });
      const target = resolved.downloadUrl ?? resolved.streamUrl;
      if (target) {
        triggerFileDownload(target, filename, {
          resumable: isResumableYoCinema,
          movie: activeMovie,
          subtitle: epSubtitle,
          sourceMeta: epSourceMeta,
        });
      }
    } finally {
      setIsResolvingAction(false);
    }
  };

  return (
    <div className="mx-auto min-h-[80vh] max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-10">
      <div className="mb-6 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#F6F2EC]/12 bg-[#131115] px-4 py-2 text-xs font-medium text-[#D6CFC7] transition-colors hover:border-[#F6F2EC]/30 hover:text-[#F6F2EC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back</span>
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#F6F2EC]/12 bg-[#131115]">
        <div className="grid grid-cols-1 gap-8 p-6 sm:p-8 lg:p-10 md:grid-cols-12">
          <div className="md:col-span-4 lg:col-span-3">
            <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-[#F6F2EC]/10 bg-[#1A171D]">
              <MoviePoster
                posterUrl={activeMovie.posterUrl}
                title={activeMovie.title}
                subtitle={activeMovie.vjName ?? activeMovie.durationOrSeasons}
                genre={activeMovie.genres[0] ?? 'Feature'}
              />
              {isNonTranslated && (
                <span className="absolute left-3 top-3 rounded-md border border-[#F6F2EC]/20 bg-[#0B0A0C]/85 px-2.5 py-1 text-[11px] font-semibold text-[#F6F2EC] backdrop-blur-md">
                  Non translated
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-6 md:col-span-8 lg:col-span-9">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#B3ACA3]">
                <span className="font-medium text-[#FF6B57]">{primaryGenre}</span>
                <span aria-hidden="true">·</span>
                <span>{activeMovie.type === 'series' ? 'Series' : 'Movie'}</span>
                {activeMovie.year && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{activeMovie.year}</span>
                  </>
                )}
                {activeMovie.quality && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{activeMovie.quality}</span>
                  </>
                )}
                {activeMovie.vjName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{activeMovie.vjName}</span>
                  </>
                )}
                {activeMovie.serverLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-semibold text-[#FF6B57]">
                      {activeMovie.serverLabel}
                    </span>
                  </>
                )}
                {activeMovie.country && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{activeMovie.country}</span>
                  </>
                )}
              </div>

              <div>
                <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F6F2EC] sm:text-4xl">
                  {activeMovie.title}
                </h1>
                {activeMovie.tagline && (
                  <p className="mt-1 text-sm italic text-[#B3ACA3]">{activeMovie.tagline}</p>
                )}
              </div>

              <p className="max-w-3xl text-sm leading-relaxed text-[#D6CFC7]">
                {activeMovie.synopsis}
              </p>

              {(activeMovie.director || activeMovie.cast.length > 0 || isLoadingDetails) && (
                <dl className="grid grid-cols-1 gap-3 border-t border-[#F6F2EC]/10 pt-4 text-xs sm:grid-cols-2">
                  {activeMovie.director && (
                    <div>
                      <dt className="text-[#8B8379]">Director</dt>
                      <dd className="mt-1 text-[#F6F2EC]">{activeMovie.director}</dd>
                    </div>
                  )}
                  {activeMovie.cast.length > 0 && (
                    <div className={activeMovie.director ? '' : 'sm:col-span-2'}>
                      <dt className="text-[#8B8379]">Cast</dt>
                      <dd className="mt-1 text-[#F6F2EC] leading-relaxed">
                        {activeMovie.cast.slice(0, 8).join(', ')}
                      </dd>
                    </div>
                  )}
                  {isLoadingDetails && activeMovie.cast.length === 0 && (
                    <div className="sm:col-span-2 text-[#8B8379]">
                      Loading cast, director, and streams…
                    </div>
                  )}
                </dl>
              )}

              {/* VJ / Stream Version Selector (Translated Server 1 only) */}
              {activeMovie.vjStreams.length > 0 && (
                <div className="space-y-2 border-t border-[#F6F2EC]/10 pt-4">
                  <p className="text-xs font-medium text-[#B3ACA3]">Available Streams</p>
                  <div className="flex flex-wrap gap-2">
                    {activeMovie.vjStreams.map((stream) => {
                      const isActive = selectedVjUrl === stream.videoUrl;
                      return (
                        <button
                          key={stream.id || stream.vjName}
                          type="button"
                          onClick={() => {
                            setSelectedEpisode(null);
                            setSelectedVjUrl(stream.videoUrl);
                            launchPlayer(null, stream.videoUrl);
                          }}
                          className={`min-h-[38px] rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] ${
                            isActive
                              ? 'border-[#FF6B57] bg-[#FF6B57] text-[#0B0A0C]'
                              : 'border-[#F6F2EC]/12 bg-[#1A171D] text-[#D6CFC7] hover:border-[#F6F2EC]/30 hover:text-[#F6F2EC]'
                          }`}
                        >
                          {stream.vjName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Info Screen Action Bar: Watch, Download, Trailer, Save to List, Share, Report Issue */}
            <div className="flex flex-wrap items-center gap-2.5 border-t border-[#F6F2EC]/10 pt-5">
              {(activeStreamCandidate || activeMovie.hasPlayableStream) && (
                <button
                  type="button"
                  disabled={isResolvingAction}
                  onClick={() => void handleMainWatch()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#FF6B57] px-5 py-2.5 text-sm font-semibold text-[#0B0A0C] transition-colors hover:bg-[#FF806E] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
                >
                  {isResolvingAction ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  )}
                  <span>Watch</span>
                </button>
              )}

              {(activeDownloadCandidate || activeMovie.hasPlayableStream) && (
                <button
                  type="button"
                  disabled={isResolvingAction}
                  onClick={() => void handleMainDownload()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#F6F2EC]/15 bg-[#1A171D] px-4 py-2.5 text-sm font-medium text-[#F6F2EC] transition-colors hover:border-[#F6F2EC]/35 hover:bg-[#242029] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
                >
                  <Download className="h-4 w-4 text-[#D6CFC7]" aria-hidden="true" />
                  <span>Download</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onOpenTrailer(activeMovie)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#F6F2EC]/15 bg-[#1A171D] px-4 py-2.5 text-sm font-medium text-[#F6F2EC] transition-colors hover:border-[#F6F2EC]/35 hover:bg-[#242029] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
              >
                <Film className="h-4 w-4 text-[#FF6B57]" aria-hidden="true" />
                <span>Trailer</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleSave(activeMovie)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] ${
                  saved
                    ? 'border-[#FF6B57] bg-[#FF6B57]/15 text-[#FF806E] hover:bg-[#FF6B57]/25'
                    : 'border-[#F6F2EC]/15 bg-[#1A171D] text-[#F6F2EC] hover:border-[#F6F2EC]/35 hover:bg-[#242029]'
                }`}
              >
                <Bookmark className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} aria-hidden="true" />
                <span>{saved ? 'Saved to List' : 'Save to List'}</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenShare(activeMovie)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#F6F2EC]/15 bg-[#1A171D] px-4 py-2.5 text-sm font-medium text-[#F6F2EC] transition-colors hover:border-[#F6F2EC]/35 hover:bg-[#242029] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
              >
                <Share2 className="h-4 w-4 text-[#D6CFC7]" aria-hidden="true" />
                <span>Share</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenReport(activeMovie)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#F6F2EC]/15 bg-[#1A171D] px-4 py-2.5 text-sm font-medium text-[#D6CFC7] transition-colors hover:border-[#F6F2EC]/35 hover:text-[#F6F2EC] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
              >
                <Flag className="h-4 w-4" aria-hidden="true" />
                <span>Report Issue</span>
              </button>
            </div>
          </div>
        </div>

        {/* Series Seasons & Numbered Episodes (Click selects; Play & Download buttons act) */}
        {activeMovie.type === 'series' && (seasonNumbers.length > 0 || episodes.length > 0) && (
          <div className="border-t border-[#F6F2EC]/10 px-6 py-6 sm:px-8 lg:px-10">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#F6F2EC]">
                  Seasons &amp; Episodes
                </h2>
                <p className="mt-0.5 text-xs text-[#8B8379]">
                  Select an episode, then choose Play or Download.
                </p>
              </div>
              {seasonNumbers.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {seasonNumbers.map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => {
                        setSelectedEpisode(null);
                        void selectSeason(num);
                      }}
                      className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors tabular-nums cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] ${
                        activeSeason === num
                          ? 'bg-[#FF6B57] text-[#0B0A0C]'
                          : 'border border-[#F6F2EC]/10 bg-[#1A171D] text-[#D6CFC7] hover:text-[#F6F2EC]'
                      }`}
                    >
                      Season {num}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {isLoadingSeason || (isLoadingDetails && episodes.length === 0) ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-20 animate-pulse rounded-xl border border-[#F6F2EC]/5 bg-[#1A171D]"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {episodes.map((ep) => {
                  const isSelected = selectedEpisode?.id === ep.id;
                  const codeLabel = `S${String(ep.seasonNumber).padStart(2, '0')} E${String(
                    ep.episodeNumber
                  ).padStart(2, '0')}`;
                  const canActOnEpisode = Boolean(
                    ep.videoUrl ||
                      activeMovie.sourceKind === 'amd2' ||
                      activeMovie.sourceKind === 'axis'
                  );

                  return (
                    <div
                      key={ep.id}
                      className={`flex items-center justify-between gap-2.5 rounded-xl border p-3.5 transition-colors ${
                        isSelected
                          ? 'border-[#FF6B57] bg-[#FF6B57]/12'
                          : 'border-[#F6F2EC]/10 bg-[#1A171D] hover:border-[#F6F2EC]/25'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedEpisode(ep)}
                        aria-pressed={isSelected}
                        className="min-w-0 flex-1 rounded-md text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
                      >
                        <p className="font-mono text-[11px] font-medium text-[#FF6B57] tabular-nums">
                          {codeLabel}
                        </p>
                        <p className="text-xs font-semibold text-[#F6F2EC] truncate">
                          {formatEpisodeHeading(ep)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#B3ACA3]">
                          {ep.duration}
                          {ep.vjName ? ` · ${ep.vjName}` : ''}
                        </p>
                      </button>

                      {canActOnEpisode && (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handlePlayEpisode(ep)}
                            aria-label={`Play ${formatEpisodeHeading(ep)}`}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#FF6B57] px-3 text-xs font-semibold text-[#0B0A0C] transition-colors hover:bg-[#FF806E] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
                          >
                            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                            <span>Play</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleDownloadEpisode(ep)}
                            aria-label={`Download ${formatEpisodeHeading(ep)}`}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#F6F2EC]/12 bg-[#131115] text-[#D6CFC7] transition-colors hover:border-[#F6F2EC]/30 hover:text-[#F6F2EC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* More Like This */}
        {activeMovie.similarMovies && activeMovie.similarMovies.length > 0 && (
          <div className="border-t border-[#F6F2EC]/10 px-6 py-6 sm:px-8 lg:px-10">
            <h2 className="mb-4 font-display text-xl font-semibold text-[#F6F2EC]">
              More Like This
            </h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
              {activeMovie.similarMovies.slice(0, 5).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectMovie(item)}
                  className="group text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] rounded-lg"
                >
                  <div className="aspect-[2/3] w-full overflow-hidden rounded-lg border border-[#F6F2EC]/10 bg-[#1A171D]">
                    <MoviePoster
                      posterUrl={item.posterUrl}
                      title={item.title}
                      subtitle={item.vjName ?? item.durationOrSeasons}
                      genre={item.genres[0] ?? 'Feature'}
                    />
                  </div>
                  <p className="mt-2 text-xs font-medium text-[#D6CFC7] group-hover:text-[#F6F2EC] truncate">
                    {item.title}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
