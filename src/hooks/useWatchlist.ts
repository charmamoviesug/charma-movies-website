import { useCallback, useEffect, useState } from 'react';
import type { Movie } from '../types/movie';

const STORAGE_KEY = 'mad_movies_watchlist_v1';

export function useWatchlist() {
  const [watchlist, setWatchlist] = useState<Movie[]>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Movie[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(watchlist));
    } catch {
      // Ignore storage quota issues
    }
  }, [watchlist]);

  const isSaved = useCallback(
    (movieId: string) => watchlist.some((item) => item.id === movieId),
    [watchlist]
  );

  const toggleSave = useCallback((movie: Movie) => {
    setWatchlist((prev) => {
      const exists = prev.some((item) => item.id === movie.id);
      if (exists) {
        return prev.filter((item) => item.id !== movie.id);
      }
      return [movie, ...prev];
    });
  }, []);

  const removeFromWatchlist = useCallback((movieId: string) => {
    setWatchlist((prev) => prev.filter((item) => item.id !== movieId));
  }, []);

  const clearWatchlist = useCallback(() => {
    setWatchlist([]);
  }, []);

  return {
    watchlist,
    isSaved,
    toggleSave,
    removeFromWatchlist,
    clearWatchlist,
  };
}
