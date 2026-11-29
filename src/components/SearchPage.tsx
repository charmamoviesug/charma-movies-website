import { ArrowLeft } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import type { MediaTypeFilter, Movie } from '../types/movie';
import { MovieGrid } from './MovieGrid';
import { SearchCommandBar } from './SearchCommandBar';

interface SearchPageProps {
  query: string;
  onQueryChange: (value: string) => void;
  mediaType: MediaTypeFilter;
  onMediaTypeChange: (type: MediaTypeFilter) => void;
  results: Movie[];
  isSearching: boolean;
  isSearchActive: boolean;
  error: string | null;
  isSaved: (id: string) => boolean;
  onSelectMovie: (movie: Movie) => void;
  onPlayMovie: (movie: Movie) => void;
  onDownloadMovie?: (movie: Movie) => void;
  onToggleSave: (movie: Movie) => void;
  onRetry: () => void;
  onBack: () => void;
}

export function SearchPage({
  query,
  onQueryChange,
  mediaType,
  onMediaTypeChange,
  results,
  isSearching,
  isSearchActive,
  error,
  isSaved,
  onSelectMovie,
  onPlayMovie,
  onDownloadMovie,
  onToggleSave,
  onRetry,
  onBack,
}: SearchPageProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, []);

  const translatedResults = useMemo(
    () => results.filter((m) => m.isTranslated !== false),
    [results]
  );

  const nonTranslatedResults = useMemo(
    () => results.filter((m) => m.isTranslated === false),
    [results]
  );

  const resetFilters = () => {
    onQueryChange('');
    onMediaTypeChange('all');
    inputRef.current?.focus();
  };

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

        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#FF6B57]">Search</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F6F2EC] sm:text-4xl">
            Find Movies &amp; Series
          </h1>
        </div>

        <SearchCommandBar
          inputRef={inputRef}
          query={query}
          onQueryChange={onQueryChange}
          mediaType={mediaType}
          onMediaTypeChange={onMediaTypeChange}
          isSearchActive={isSearchActive}
          isSearching={isSearching}
          showSearchInput
        />
      </div>

      {!isSearchActive ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#F6F2EC]/10 bg-[#131115] px-6 py-16 text-center">
          <p className="font-display text-xl font-semibold text-[#F6F2EC]">
            Start typing to search
          </p>
          <p className="mt-2 max-w-md text-sm text-[#B3ACA3]">
            Search seamlessly across translated servers, original releases, and Nollywood titles.
          </p>
        </div>
      ) : isSearching || error || results.length === 0 ? (
        <MovieGrid
          movies={results}
          isLoading={isSearching}
          error={error}
          isSearchActive
          isSaved={isSaved}
          onSelectMovie={onSelectMovie}
          onPlayMovie={onPlayMovie}
          onToggleSave={onToggleSave}
          onRetry={onRetry}
          onResetFilters={resetFilters}
        />
      ) : (
        <div className="space-y-12">
          {translatedResults.length > 0 && (
            <section className="space-y-5">
              <div className="flex items-baseline justify-between gap-4 border-b border-[#F6F2EC]/10 pb-3">
                <h2 className="font-display text-xl font-semibold text-[#F6F2EC]">
                  Translated
                </h2>
                <span className="font-mono text-xs text-[#8B8379] tabular-nums">
                  {translatedResults.length} {translatedResults.length === 1 ? 'title' : 'titles'}
                </span>
              </div>

              <MovieGrid
                movies={translatedResults}
                isLoading={false}
                error={null}
                isSearchActive
                isSaved={isSaved}
                onSelectMovie={onSelectMovie}
                onPlayMovie={onPlayMovie}
                onDownloadMovie={onDownloadMovie}
                onToggleSave={onToggleSave}
                onRetry={onRetry}
                onResetFilters={resetFilters}
              />
            </section>
          )}

          {nonTranslatedResults.length > 0 && (
            <section className="space-y-5">
              <div className="flex items-baseline justify-between gap-4 border-b border-[#F6F2EC]/10 pb-3">
                <h2 className="font-display text-xl font-semibold text-[#F6F2EC]">
                  Non Translated
                </h2>
                <span className="font-mono text-xs text-[#8B8379] tabular-nums">
                  {nonTranslatedResults.length}{' '}
                  {nonTranslatedResults.length === 1 ? 'title' : 'titles'}
                </span>
              </div>

              <MovieGrid
                movies={nonTranslatedResults}
                isLoading={false}
                error={null}
                isSearchActive
                isSaved={isSaved}
                onSelectMovie={onSelectMovie}
                onPlayMovie={onPlayMovie}
                onDownloadMovie={onDownloadMovie}
                onToggleSave={onToggleSave}
                onRetry={onRetry}
                onResetFilters={resetFilters}
              />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
