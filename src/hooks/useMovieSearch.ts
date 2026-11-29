import { useCallback, useEffect, useRef, useState } from 'react';
import { searchMoviesCatalog } from '../services/movieApi';
import type { MediaTypeFilter, Movie } from '../types/movie';
import { useDebounce } from './useDebounce';

interface SearchState {
  results: Movie[];
  total: number;
  isSearching: boolean;
  error: string | null;
}

export function useMovieSearch(query: string, mediaType: MediaTypeFilter) {
  const debouncedQuery = useDebounce(query.trim(), 240);
  const [state, setState] = useState<SearchState>({
    results: [],
    total: 0,
    isSearching: false,
    error: null,
  });

  const controllerRef = useRef<AbortController | null>(null);

  const runSearch = useCallback(async (q: string, type: MediaTypeFilter) => {
    controllerRef.current?.abort();

    if (q.length < 2) {
      setState({ results: [], total: 0, isSearching: false, error: null });
      return;
    }

    const controller = new AbortController();
    controllerRef.current = controller;
    setState((prev) => ({ ...prev, isSearching: true, error: null }));

    try {
      const response = await searchMoviesCatalog(q, type, controller.signal);
      setState({
        results: response.results,
        total: response.total,
        isSearching: false,
        error: null,
      });
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setState((prev) => ({
        ...prev,
        isSearching: false,
        error: (err as Error).message || 'Search request failed.',
      }));
    }
  }, []);

  useEffect(() => {
    runSearch(debouncedQuery, mediaType);
    return () => {
      controllerRef.current?.abort();
    };
  }, [debouncedQuery, mediaType, runSearch]);

  return {
    ...state,
    isSearchActive: query.trim().length >= 2,
    retrySearch: () => runSearch(debouncedQuery, mediaType),
  };
}
