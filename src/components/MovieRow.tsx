import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef } from 'react';
import type { Movie } from '../types/movie';
import { MovieCard } from './MovieCard';

interface MovieRowProps {
  title: string;
  subtitle?: string;
  movies: Movie[];
  ranked?: boolean;
  isLoading?: boolean;
  isSaved: (id: string) => boolean;
  onSelectMovie: (movie: Movie) => void;
  onPlayMovie: (movie: Movie) => void;
  onDownloadMovie?: (movie: Movie) => void;
  onToggleSave: (movie: Movie) => void;
}

export function MovieRow({
  title,
  subtitle,
  movies,
  ranked = false,
  isLoading = false,
  isSaved,
  onSelectMovie,
  onPlayMovie,
  onDownloadMovie,
  onToggleSave,
}: MovieRowProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  if (!isLoading && movies.length === 0) return null;

  const scrollByAmount = (direction: 'left' | 'right') => {
    const node = scrollRef.current;
    if (!node) return;
    const distance = Math.max(320, node.clientWidth * 0.78);
    node.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold tracking-tight text-[#F6F2EC] sm:text-2xl">
            {title}
          </h2>
          {subtitle && <p className="text-xs text-[#B3ACA3]">{subtitle}</p>}
        </div>

        <div className="hidden sm:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => scrollByAmount('left')}
            aria-label={`Scroll ${title} left`}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#F6F2EC]/10 bg-[#131115] text-[#D6CFC7] transition-colors hover:border-[#F6F2EC]/25 hover:text-[#F6F2EC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount('right')}
            aria-label={`Scroll ${title} right`}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#F6F2EC]/10 bg-[#131115] text-[#D6CFC7] transition-colors hover:border-[#F6F2EC]/25 hover:text-[#F6F2EC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex gap-4 overflow-hidden pb-3">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div key={idx} className="w-[165px] shrink-0 sm:w-[195px] lg:w-[215px] space-y-3">
              <div className="aspect-[2/3] w-full animate-pulse rounded-xl border border-[#F6F2EC]/5 bg-[#131115]" />
              <div className="h-4 w-3/4 animate-pulse rounded bg-[#1A171D]" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-[#1A171D]" />
            </div>
          ))}
        </div>
      ) : (
        <div
          ref={scrollRef}
          className="cinema-rail-scroll flex gap-5 overflow-x-auto pb-3 scroll-smooth"
        >
          {movies.map((movie, idx) => (
            <div
              key={movie.id}
              className={
                ranked
                  ? 'w-[195px] shrink-0 sm:w-[225px] lg:w-[245px]'
                  : 'w-[160px] shrink-0 sm:w-[190px] lg:w-[210px]'
              }
            >
              <MovieCard
                movie={movie}
                rank={ranked ? idx + 1 : undefined}
                isSaved={isSaved(movie.id)}
                onSelect={onSelectMovie}
                onPlay={onPlayMovie}
                onDownload={onDownloadMovie}
                onToggleSave={onToggleSave}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
