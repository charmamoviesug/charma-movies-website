import { Film, Play, X } from 'lucide-react';
import { useEffect } from 'react';
import { useMovieDetails } from '../hooks/useMovieDetails';
import type { Movie } from '../types/movie';

interface TrailerPageProps {
  movie: Movie;
  onWatchFullStream: (movie: Movie) => void;
  onClose: () => void;
}

function extractYoutubeId(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtu.be')) {
      return parsed.pathname.replace(/^\//, '').split('/')[0] || null;
    }
    if (parsed.hostname.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v) return v;
      const embedMatch = parsed.pathname.match(/\/embed\/([^/?]+)/);
      if (embedMatch) return embedMatch[1];
    }
  } catch {
    // Not a URL
  }
  return null;
}

export function TrailerPage({ movie: initialMovie, onWatchFullStream, onClose }: TrailerPageProps) {
  const { movie, isLoadingDetails } = useMovieDetails(initialMovie);
  const activeMovie = movie ?? initialMovie;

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

  const trailerKey = activeMovie.trailerKey || extractYoutubeId(activeMovie.trailerUrl);
  const trailerUrl = trailerKey ? null : activeMovie.trailerUrl;
  const hasFullStream = Boolean(
    activeMovie.videoUrl ||
      activeMovie.vjStreams?.[0]?.videoUrl ||
      activeMovie.hasPlayableStream
  );

  return (
    <div className="mx-auto min-h-[80vh] max-w-[1440px] px-6 py-8 lg:px-10 lg:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#F6F2EC]/10 pb-4">
        <div className="flex min-w-0 items-center gap-3">
          <Film className="h-5 w-5 shrink-0 text-[#FF6B57]" aria-hidden="true" />
          <h1 className="font-display text-2xl font-semibold text-[#F6F2EC] truncate">
            {activeMovie.title} — Trailer
          </h1>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close trailer"
          className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#F6F2EC]/15 bg-[#131115] px-4 py-2 text-sm font-semibold text-[#F6F2EC] transition-colors hover:border-[#F6F2EC]/35 hover:bg-[#1A171D] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
          <span>Close</span>
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#F6F2EC]/12 bg-black shadow-2xl">
        {trailerKey ? (
          <iframe
            src={`https://www.youtube.com/embed/${encodeURIComponent(trailerKey)}?autoplay=1&rel=0`}
            title={`${activeMovie.title} trailer`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="aspect-video w-full"
          />
        ) : trailerUrl ? (
          <video
            src={trailerUrl}
            controls
            autoPlay
            playsInline
            className="aspect-video w-full bg-black"
          />
        ) : isLoadingDetails ? (
          <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 px-6 text-center">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#FF6B57] border-t-transparent" />
            <p className="text-sm text-[#B3ACA3]">Loading trailer preview…</p>
          </div>
        ) : (
          <div className="flex aspect-video w-full flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="font-display text-2xl font-semibold text-[#F6F2EC]">
              Trailer not available for this release
            </p>
            <p className="max-w-md text-sm text-[#B3ACA3]">
              An official trailer is not listed for this title right now.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {hasFullStream && (
                <button
                  type="button"
                  onClick={() => onWatchFullStream(activeMovie)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#FF6B57] px-5 py-2.5 text-sm font-semibold text-[#0B0A0C] transition-colors hover:bg-[#FF806E] whitespace-nowrap cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>Watch Full Title</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#F6F2EC]/15 bg-[#131115] px-5 py-2.5 text-sm font-medium text-[#F6F2EC] transition-colors hover:border-[#F6F2EC]/30 whitespace-nowrap cursor-pointer"
              >
                <span>Back to Info Screen</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
