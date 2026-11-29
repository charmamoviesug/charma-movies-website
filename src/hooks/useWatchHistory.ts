import { useCallback, useEffect, useState } from 'react';
import type { EpisodeItem, Movie } from '../types/movie';

export interface WatchHistoryEntry {
  id: string;
  movie: Movie;
  episode?: EpisodeItem | null;
  progressSeconds: number;
  durationSeconds: number;
  updatedAt: string;
}

const STORAGE_KEY = 'charma_movies_watch_history_v1';
const MAX_HISTORY_ITEMS = 50;

function readInitialHistory(): WatchHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as WatchHistoryEntry[];
    return Array.isArray(parsed) ? parsed.filter((item) => Boolean(item?.id && item?.movie)) : [];
  } catch {
    return [];
  }
}

export function useWatchHistory() {
  const [history, setHistory] = useState<WatchHistoryEntry[]>(readInitialHistory);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  const recordProgress = useCallback(
    (
      movie: Movie,
      progressSeconds: number,
      durationSeconds: number,
      episode?: EpisodeItem | null
    ) => {
      const safeProgress = Number.isFinite(progressSeconds) && progressSeconds >= 0 ? progressSeconds : 0;
      const safeDuration = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : 0;

      // Sanitize transient CDN/stream URLs on stored movie only slightly? Keep core metadata cleanly
      const sanitizedMovie: Movie = {
        ...movie,
        episodes: undefined,
        similarMovies: undefined,
      };

      setHistory((prev) => {
        const existing = prev.find((entry) => entry.id === movie.id);
        const nextEntry: WatchHistoryEntry = {
          id: movie.id,
          movie: sanitizedMovie,
          episode: episode !== undefined ? episode : existing?.episode ?? null,
          progressSeconds: Math.floor(safeProgress),
          durationSeconds: Math.floor(safeDuration),
          updatedAt: new Date().toISOString(),
        };
        const rest = prev.filter((entry) => entry.id !== movie.id);
        return [nextEntry, ...rest].slice(0, MAX_HISTORY_ITEMS);
      });
    },
    []
  );

  const getResumeTime = useCallback(
    (movieId: string, episodeId?: string | null): number => {
      const entry = history.find((item) => item.id === movieId);
      if (!entry) return 0;
      if (episodeId && entry.episode?.id && entry.episode.id !== episodeId) {
        return 0;
      }
      if (entry.progressSeconds < 5) return 0;
      if (entry.durationSeconds > 30 && entry.progressSeconds >= entry.durationSeconds - 12) {
        return 0;
      }
      return entry.progressSeconds;
    },
    [history]
  );

  const removeFromHistory = useCallback((movieId: string) => {
    setHistory((prev) => prev.filter((entry) => entry.id !== movieId));
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
  }, []);

  return {
    history,
    recordProgress,
    getResumeTime,
    removeFromHistory,
    clearHistory,
  };
}
