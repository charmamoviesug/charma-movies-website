import { Download, Heart, Play } from 'lucide-react';
import { resolveAndDownloadMovie } from '../services/movieApi';
import type { Movie } from '../types/movie';
import { MoviePoster } from './MoviePoster';

interface MovieCardProps {
  movie: Movie;
  isSaved: boolean;
  rank?: number;
  onSelect: (movie: Movie) => void;
  onPlay: (movie: Movie) => void;
  onDownload?: (movie: Movie) => void;
  onToggleSave: (movie: Movie) => void;
}

export function MovieCard({
  movie,
  isSaved,
  rank,
  onSelect,
  onPlay,
  onDownload,
  onToggleSave,
}: MovieCardProps) {
  const primaryGenre = movie.genres[0] ?? (movie.type === 'series' ? 'Series' : 'Feature');
  const rankLabel = rank !== undefined ? String(rank).padStart(2, '0') : null;
  const canPlayOrDownload = Boolean(movie.videoUrl || movie.hasPlayableStream);
  const isNonTranslated = movie.isTranslated === false;
  const serverBadgeText = movie.showServerBadge ? movie.serverLabel : undefined;

  return (
    <article className="group flex flex-col">
      <div className="flex items-end gap-2.5">
        {rankLabel && (
          <span
            aria-label={`Rank ${rank}`}
            className="font-display text-3xl font-semibold leading-none tracking-tight text-[#FF6B57] tabular-nums select-none pb-1 shrink-0"
          >
            {rankLabel}
          </span>
        )}

        <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-[#F6F2EC]/10 bg-[#131115] transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:border-[#F6F2EC]/30">
          <button
            type="button"
            onClick={() => onSelect(movie)}
            aria-label={`Open details for ${movie.title}`}
            className="block h-full w-full cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
          >
            <MoviePoster
              posterUrl={movie.posterUrl}
              title={movie.title}
              subtitle={movie.vjName ?? (movie.type === 'series' ? 'Series' : 'Feature Film')}
              genre={primaryGenre}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0B0A0C]/92 via-[#0B0A0C]/45 to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100"
            />
          </button>

          {/* Top-Left Poster Badge: Non translated OR Server Differentiation */}
          {(isNonTranslated || serverBadgeText) && (
            <div className="pointer-events-none absolute left-2.5 top-2.5 z-10 flex flex-col gap-1">
              {isNonTranslated && (
                <span className="inline-flex items-center rounded-md border border-[#F6F2EC]/20 bg-[#0B0A0C]/85 px-2 py-1 text-[10px] font-semibold tracking-tight text-[#F6F2EC] backdrop-blur-md">
                  Non translated
                </span>
              )}
              {serverBadgeText && (
                <span className="inline-flex items-center rounded-md border border-[#FF6B57]/40 bg-[#0B0A0C]/90 px-2 py-1 font-mono text-[10px] font-semibold tracking-tight text-[#FF6B57] backdrop-blur-md">
                  {serverBadgeText}
                </span>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave(movie);
            }}
            aria-label={isSaved ? `Remove ${movie.title} from favorites` : `Save ${movie.title} to favorites`}
            aria-pressed={isSaved}
            className={`absolute right-2.5 top-2.5 flex h-10 w-10 items-center justify-center rounded-lg border backdrop-blur-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] ${
              isSaved
                ? 'border-[#FF6B57] bg-[#FF6B57] text-[#0B0A0C]'
                : 'border-[#F6F2EC]/15 bg-[#0B0A0C]/70 text-[#F6F2EC] hover:bg-[#0B0A0C]/90'
            }`}
          >
            <Heart className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
          </button>

          {canPlayOrDownload && (
            <div className="absolute inset-x-2.5 bottom-2.5 flex items-center gap-2 opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-within:opacity-100">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPlay(movie);
                }}
                aria-label={`Watch ${movie.title}`}
                className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#FF6B57] px-3 py-1.5 text-xs font-semibold text-[#0B0A0C] transition-colors hover:bg-[#FF806E] whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>Watch</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onDownload) {
                    onDownload(movie);
                  } else {
                    void resolveAndDownloadMovie(movie);
                  }
                }}
                aria-label={`Download ${movie.title}`}
                className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-lg border border-[#F6F2EC]/20 bg-[#0B0A0C]/80 text-[#F6F2EC] transition-colors hover:bg-[#0B0A0C] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Unboxed Clean Metadata */}
      <button
        type="button"
        onClick={() => onSelect(movie)}
        className={`mt-3 flex flex-col gap-0.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] rounded-sm ${
          rankLabel ? 'pl-9' : ''
        }`}
      >
        <h3 className="text-sm font-semibold leading-snug text-[#F6F2EC] transition-colors group-hover:text-white truncate">
          {movie.title}
        </h3>
        <div className="flex items-center gap-1.5 text-xs text-[#B3ACA3] truncate">
          <span className="truncate">{primaryGenre}</span>
          <span aria-hidden="true">·</span>
          <span>{movie.type === 'series' ? 'Series' : 'Movie'}</span>
          {movie.year && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{movie.year}</span>
            </>
          )}
        </div>
        {(movie.vjName || serverBadgeText || movie.isNigerian) && (
          <p className="text-xs text-[#8B8379] truncate">
            {[
              movie.vjName,
              serverBadgeText,
              movie.isNigerian ? 'Nigeria' : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
      </button>
    </article>
  );
}
