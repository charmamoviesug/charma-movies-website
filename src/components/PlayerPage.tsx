import { Download, Loader2, Play, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useMovieDetails } from '../hooks/useMovieDetails';
import { resolveStreamForTitle, triggerFileDownload } from '../services/movieApi';
import type { EpisodeItem, Movie, StreamQualityOption, SubtitleTrack } from '../types/movie';
import { InlineVideoPlayer } from './InlineVideoPlayer';

interface PlayerPageProps {
  movie: Movie;
  initialEpisode?: EpisodeItem | null;
  initialStreamUrl?: string | null;
  initialDownloadUrl?: string | null;
  initialQualities?: StreamQualityOption[];
  initialCaptions?: SubtitleTrack[];
  initialTimeSeconds?: number;
  onSaveProgress?: (
    movie: Movie,
    progressSeconds: number,
    durationSeconds: number,
    episode?: EpisodeItem | null
  ) => void;
  onClose: () => void;
  onRequestDownload?: (movie: Movie, episode?: EpisodeItem, preloadedQualities?: StreamQualityOption[]) => void;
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

export function PlayerPage({
  movie: initialMovie,
  initialEpisode = null,
  initialStreamUrl = null,
  initialDownloadUrl = null,
  initialQualities = [],
  initialCaptions = [],
  initialTimeSeconds = 0,
  onSaveProgress,
  onClose,
  onRequestDownload,
}: PlayerPageProps) {
  const { movie, episodes } = useMovieDetails(initialMovie);
  const activeMovie = movie ?? initialMovie;

  const [currentEpisode, setCurrentEpisode] = useState<EpisodeItem | null>(initialEpisode);
  const [streamUrl, setStreamUrl] = useState<string | null>(
    initialStreamUrl ??
      initialEpisode?.videoUrl ??
      initialMovie.videoUrl ??
      initialMovie.vjStreams?.[0]?.videoUrl ??
      null
  );
  const [downloadUrl, setDownloadUrl] = useState<string | null>(
    initialDownloadUrl ?? initialEpisode?.downloadUrl ?? initialStreamUrl ?? initialMovie.downloadUrl ?? null
  );
  const [qualities, setQualities] = useState<StreamQualityOption[]>(
    initialQualities.length > 0 ? initialQualities : initialMovie.qualities ?? []
  );
  const [captions, setCaptions] = useState<SubtitleTrack[]>(
    initialCaptions.length > 0 ? initialCaptions : initialMovie.captions ?? []
  );
  const [isResolving, setIsResolving] = useState<boolean>(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [resumePosition, setResumePosition] = useState<number>(initialTimeSeconds);

  useEffect(() => {
    setResumePosition(initialTimeSeconds);
  }, [initialMovie.id, initialEpisode?.id, initialTimeSeconds]);

  useEffect(() => {
    if (streamUrl && onSaveProgress) {
      onSaveProgress(activeMovie, resumePosition, 0, currentEpisode);
    }
    // Record title in watch history once playback opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streamUrl]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const loadStream = useCallback(
    async (targetMovie: Movie, ep?: EpisodeItem | null) => {
      setIsResolving(true);
      setResolveError(null);
      try {
        const resolved = await resolveStreamForTitle({
          id: targetMovie.id,
          type: targetMovie.type,
          detailPath: targetMovie.detailPath,
          season: ep ? ep.seasonNumber : targetMovie.type === 'series' ? 1 : undefined,
          episode: ep ? ep.episodeNumber : targetMovie.type === 'series' ? 1 : undefined,
        });
        if (!resolved.streamUrl) {
          setResolveError('No playable stream was returned for this title.');
          return;
        }
        setStreamUrl(resolved.streamUrl);
        setDownloadUrl(resolved.downloadUrl ?? resolved.streamUrl);
        if (resolved.qualities) setQualities(resolved.qualities);
        if (resolved.captions) setCaptions(resolved.captions);
      } catch (err) {
        setResolveError((err as Error).message || 'Unable to load video stream.');
      } finally {
        setIsResolving(false);
      }
    },
    []
  );

  // Sync enriched details or resolve lazily if streamUrl is missing
  useEffect(() => {
    if (streamUrl) return;
    if (currentEpisode?.videoUrl) {
      setStreamUrl(currentEpisode.videoUrl);
      setDownloadUrl(currentEpisode.downloadUrl ?? currentEpisode.videoUrl);
      return;
    }
    const candidate =
      !initialEpisode &&
      (activeMovie.videoUrl || activeMovie.vjStreams?.[0]?.videoUrl || null);
    if (candidate) {
      setStreamUrl(candidate);
      setDownloadUrl(activeMovie.downloadUrl ?? candidate);
      if (activeMovie.qualities && activeMovie.qualities.length > 0) {
        setQualities(activeMovie.qualities);
      }
      if (activeMovie.captions && activeMovie.captions.length > 0) {
        setCaptions(activeMovie.captions);
      }
      return;
    }

    const targetEp =
      initialEpisode ??
      (activeMovie.type === 'series' && episodes.length > 0 ? episodes[0] : null);
    if (targetEp && !currentEpisode) {
      setCurrentEpisode(targetEp);
    }

    if (
      activeMovie.sourceKind === 'amd2' ||
      activeMovie.sourceKind === 'axis' ||
      activeMovie.id.startsWith('yc_') ||
      activeMovie.id.startsWith('ax_')
    ) {
      void loadStream(activeMovie, targetEp);
    }
  }, [activeMovie, currentEpisode, episodes, initialEpisode, loadStream, streamUrl]);

  const isResumableYoCinema =
    activeMovie.sourceKind === 'amd2' || activeMovie.id.startsWith('yc_');

  const downloadFilenameBase = currentEpisode
    ? `${activeMovie.title}_S${currentEpisode.seasonNumber}_E${currentEpisode.episodeNumber}`
    : activeMovie.title;

  const handleDownloadClick = () => {
    if (activeMovie.isTranslated === false && onRequestDownload) {
      onRequestDownload(activeMovie, currentEpisode ?? undefined, qualities);
      return;
    }
    const target = downloadUrl ?? streamUrl;
    if (target) {
      const epSubtitle = currentEpisode
        ? `S${String(currentEpisode.seasonNumber).padStart(2, '0')} E${String(
            currentEpisode.episodeNumber
          ).padStart(2, '0')}`
        : activeMovie.vjName ?? activeMovie.quality;
      triggerFileDownload(target, downloadFilenameBase, {
        resumable: isResumableYoCinema,
        movie: activeMovie,
        subtitle: epSubtitle,
        sourceMeta: {
          movieId: activeMovie.id,
          type: activeMovie.type,
          detailPath: activeMovie.detailPath,
          season: currentEpisode?.seasonNumber,
          episode: currentEpisode?.episodeNumber,
        },
      });
    }
  };

  const handleEpisodeEnded = () => {
    if (!currentEpisode || episodes.length === 0) return;
    const idx = episodes.findIndex((ep) => ep.id === currentEpisode.id);
    if (idx !== -1 && idx + 1 < episodes.length) {
      const nextEp = episodes[idx + 1];
      setCurrentEpisode(nextEp);
      setResumePosition(0);
      if (nextEp.videoUrl) {
        setStreamUrl(nextEp.videoUrl);
        setDownloadUrl(nextEp.downloadUrl ?? nextEp.videoUrl);
      } else {
        setStreamUrl(null);
        void loadStream(activeMovie, nextEp);
      }
    }
  };

  const episodeLabel = currentEpisode
    ? `S${String(currentEpisode.seasonNumber).padStart(2, '0')} E${String(
        currentEpisode.episodeNumber
      ).padStart(2, '0')} · ${formatEpisodeHeading(currentEpisode)}`
    : undefined;

  return (
    <div className="mx-auto min-h-[82vh] max-w-[1440px] px-6 py-8 lg:px-10 lg:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#F6F2EC]/10 pb-4">
        <div className="flex min-w-0 items-center gap-3">
          <Play className="h-5 w-5 shrink-0 fill-current text-[#FF6B57]" aria-hidden="true" />
          <div className="min-w-0">
            <h1 className="font-display text-xl font-semibold text-[#F6F2EC] sm:text-2xl truncate">
              {activeMovie.title}
            </h1>
            {episodeLabel && (
              <p className="mt-0.5 text-xs text-[#B3ACA3] truncate">{episodeLabel}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {(downloadUrl || streamUrl) && (
            <button
              type="button"
              onClick={handleDownloadClick}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#F6F2EC]/15 bg-[#131115] px-4 py-2 text-sm font-medium text-[#F6F2EC] transition-colors hover:border-[#F6F2EC]/35 hover:bg-[#1A171D] whitespace-nowrap cursor-pointer"
            >
              <Download className="h-4 w-4 text-[#FF6B57]" aria-hidden="true" />
              <span>Download</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close player"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#FF6B57] px-4 py-2 text-sm font-semibold text-[#0B0A0C] transition-colors hover:bg-[#FF806E] whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#F6F2EC]/12 bg-black shadow-2xl">
        {isResolving && !streamUrl ? (
          <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 px-6 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#FF6B57]" aria-hidden="true" />
            <p className="text-sm text-[#B3ACA3]">Preparing video stream…</p>
          </div>
        ) : resolveError && !streamUrl ? (
          <div className="flex aspect-video w-full flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="font-display text-xl font-semibold text-[#F6F2EC]">
              Stream unavailable right now
            </p>
            <p className="max-w-md text-xs text-[#B3ACA3]">{resolveError}</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void loadStream(activeMovie, currentEpisode)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#FF6B57] px-5 py-2.5 text-sm font-semibold text-[#0B0A0C] hover:bg-[#FF806E] cursor-pointer"
              >
                Retry Stream
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[44px] items-center rounded-lg border border-[#F6F2EC]/15 bg-[#131115] px-5 py-2.5 text-sm font-medium text-[#F6F2EC] hover:border-[#F6F2EC]/30 cursor-pointer"
              >
                Back to Info Screen
              </button>
            </div>
          </div>
        ) : streamUrl ? (
          <InlineVideoPlayer
            src={streamUrl}
            title={activeMovie.title}
            poster={activeMovie.backdropUrl ?? activeMovie.posterUrl ?? undefined}
            episodeLabel={episodeLabel}
            episodeDuration={currentEpisode?.duration}
            captions={captions}
            initialTimeSeconds={resumePosition}
            onProgress={(currentTime, duration) => {
              if (onSaveProgress) {
                onSaveProgress(activeMovie, currentTime, duration, currentEpisode);
              }
            }}
            onDownload={handleDownloadClick}
            onEnded={handleEpisodeEnded}
          />
        ) : (
          <div className="flex aspect-video w-full flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="font-display text-xl font-semibold text-[#F6F2EC]">
              Preparing player…
            </p>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center rounded-lg border border-[#F6F2EC]/15 bg-[#131115] px-5 py-2.5 text-sm font-medium text-[#F6F2EC] hover:border-[#F6F2EC]/30 cursor-pointer"
            >
              Back to Info Screen
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
