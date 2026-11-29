import { Film, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Movie } from '../types/movie';
import { MovieCard } from './MovieCard';

const PAGE_SIZE = 60;

interface MovieGridProps {
  movies: Movie[];
  isLoading: boolean;
  error: string | null;
  isSearchActive: boolean;
  isSaved: (id: string) => boolean;
  onSelectMovie: (movie: Movie) => void;
  onPlayMovie: (movie: Movie) => void;
  onDownloadMovie?: (movie: Movie) => void;
  onToggleSave: (movie: Movie) => void;
  onRetry: () => void;
  onResetFilters: () => void;
}

function GridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="space-y-3">
          <div className="aspect-[2/3] w-full animate-pulse rounded-xl border border-[#F6F2EC]/5 bg-[#131115]" />
          <div className="h-4 w-3/4 animate-pulse rounded bg-[#1A171D]" />
          <div className="h-3 w-1/2 animate-pulse rounded bg-[#1A171D]" />
        </div>
      ))}
    </div>
  );
}

export function MovieGrid({
  movies,
  isLoading,
  error,
  isSearchActive,
  isSaved,
  onSelectMovie,
  onPlayMovie,
  onDownloadMovie,
  onToggleSave,
  onRetry,
  onResetFilters,
}: MovieGridProps) {
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [movies]);

  if (isLoading) {
    return <GridSkeleton count={12} />;
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-[#F6F2EC]/12 bg-[#131115] px-6 py-16 text-center">
        <p className="font-display text-xl font-semibold text-[#F6F2EC]">Unable to load titles</p>
        <p className="mt-2 max-w-md text-sm text-[#B3ACA3]">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#FF6B57] px-5 py-2.5 text-sm font-semibold text-[#0B0A0C] transition-colors hover:bg-[#FF806E] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  if (movies.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-[#F6F2EC]/12 bg-[#131115] px-6 py-16 text-center">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#F6F2EC]/10 bg-[#1A171D] text-[#FF6B57]">
          <Film className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="font-display text-xl font-semibold text-[#F6F2EC]">No matching titles found</p>
        <p className="mt-2 max-w-md text-sm text-[#B3ACA3]">
          {isSearchActive
            ? 'Try searching for another title, cast member, or clear your filter.'
            : 'No titles match the selected filter right now.'}
        </p>
        <button
          type="button"
          onClick={onResetFilters}
          className="mt-6 inline-flex min-h-[44px] items-center rounded-lg border border-[#F6F2EC]/15 bg-[#1A171D] px-5 py-2.5 text-sm font-medium text-[#F6F2EC] transition-colors hover:border-[#F6F2EC]/30 hover:bg-[#231F27] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
        >
          Reset Filters
        </button>
      </div>
    );
  }

  const displayedMovies = isSearchActive ? movies : movies.slice(0, visibleCount);
  const hasMore = !isSearchActive && movies.length > displayedMovies.length;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {displayedMovies.map((movie) => (
          <MovieCard
            key={movie.id}
            movie={movie}
            isSaved={isSaved(movie.id)}
            onSelect={onSelectMovie}
            onPlay={onPlayMovie}
            onDownload={onDownloadMovie}
            onToggleSave={onToggleSave}
          />
        ))}
      </div>

      {hasMore && (
        <div className="flex flex-col items-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#F6F2EC]/15 bg-[#131115] px-6 py-2.5 text-sm font-semibold text-[#F6F2EC] transition-colors hover:border-[#FF6B57]/60 hover:bg-[#1A171D] cursor-pointer"
          >
            Load More Titles ({movies.length - displayedMovies.length} remaining)
          </button>
        </div>
      )}
    </div>
  );
}
