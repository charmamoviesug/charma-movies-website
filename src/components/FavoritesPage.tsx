import { ArrowLeft, Download, Heart, Info, Play, Trash2 } from 'lucide-react';
import { useEffect } from 'react';
import { resolveAndDownloadMovie } from '../services/movieApi';
import type { Movie } from '../types/movie';
import { MoviePoster } from './MoviePoster';

interface FavoritesPageProps {
  watchlist: Movie[];
  onBack: () => void;
  onSelectMovie: (movie: Movie) => void;
  onPlayMovie: (movie: Movie) => void;
  onDownloadMovie?: (movie: Movie) => void;
  onRemove: (movieId: string) => void;
  onClearAll: () => void;
}

export function FavoritesPage({
  watchlist,
  onBack,
  onSelectMovie,
  onPlayMovie,
  onDownloadMovie,
  onRemove,
  onClearAll,
}: FavoritesPageProps) {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  return (
    <div className="mx-auto min-h-[75vh] max-w-[1440px] px-6 py-10 lg:px-10 lg:py-12">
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
            <p className="text-xs font-medium text-[#FF6B57]">Saved List</p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F6F2EC] sm:text-4xl">
              Your Favorites
            </h1>
          </div>
        </div>

        {watchlist.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex min-h-[42px] items-center rounded-lg border border-[#F6F2EC]/15 bg-[#131115] px-4 py-2 text-xs font-medium text-[#D6CFC7] transition-colors hover:border-[#FF6B57]/50 hover:text-[#F6F2EC] whitespace-nowrap cursor-pointer"
          >
            Clear All Favorites
          </button>
        )}
      </div>

      {watchlist.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#F6F2EC]/10 bg-[#131115] px-6 py-20 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#F6F2EC]/10 bg-[#1A171D] text-[#FF6B57]">
            <Heart className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="font-display text-xl font-semibold text-[#F6F2EC]">
            No favorites saved yet
          </p>
          <p className="mt-2 max-w-md text-sm text-[#B3ACA3]">
            Save movies and series from any screen to keep your personal watch list handy.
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
          {watchlist.map((movie) => {
            const primaryGenre = movie.genres[0] ?? 'Feature';
            return (
              <article
                key={movie.id}
                className="flex items-center gap-4 rounded-2xl border border-[#F6F2EC]/10 bg-[#131115] p-4"
              >
                <button
                  type="button"
                  onClick={() => onSelectMovie(movie)}
                  className="h-28 w-20 shrink-0 overflow-hidden rounded-xl border border-[#F6F2EC]/10 bg-[#1A171D] cursor-pointer"
                >
                  <MoviePoster
                    posterUrl={movie.posterUrl}
                    title={movie.title}
                    subtitle={movie.vjName ?? movie.durationOrSeasons}
                    genre={primaryGenre}
                  />
                </button>

                <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                  <div>
                    <button
                      type="button"
                      onClick={() => onSelectMovie(movie)}
                      className="block w-full text-left font-display text-base font-semibold text-[#F6F2EC] hover:text-[#FF6B57] truncate cursor-pointer"
                    >
                      {movie.title}
                    </button>
                    <p className="mt-0.5 text-xs text-[#B3ACA3] truncate">
                      {primaryGenre} · {movie.type === 'series' ? 'Series' : 'Movie'}
                    </p>
                    {movie.vjName && (
                      <p className="mt-0.5 text-xs text-[#8B8379] truncate">{movie.vjName}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(movie.videoUrl || movie.hasPlayableStream) && (
                      <button
                        type="button"
                        onClick={() => onPlayMovie(movie)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#FF6B57] px-3 py-1.5 text-xs font-semibold text-[#0B0A0C] hover:bg-[#FF806E] cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        <span>Watch</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectMovie(movie)}
                      aria-label={`Details for ${movie.title}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#F6F2EC]/12 bg-[#1A171D] text-[#D6CFC7] hover:text-[#F6F2EC] cursor-pointer"
                    >
                      <Info className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    {(movie.videoUrl || movie.hasPlayableStream) && (
                      <button
                        type="button"
                        onClick={() =>
                          onDownloadMovie
                            ? onDownloadMovie(movie)
                            : void resolveAndDownloadMovie(movie)
                        }
                        aria-label={`Download ${movie.title}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#F6F2EC]/12 bg-[#1A171D] text-[#D6CFC7] hover:text-[#F6F2EC] cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemove(movie.id)}
                      aria-label={`Remove ${movie.title}`}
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
