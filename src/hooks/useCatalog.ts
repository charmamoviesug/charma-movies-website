import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchCatalog } from '../services/movieApi';
import type {
  CatalogResponse,
  GenreSummary,
  MediaTypeFilter,
  Movie,
  SortOption,
} from '../types/movie';

interface UseCatalogState {
  catalog: CatalogResponse | null;
  isLoading: boolean;
  error: string | null;
}

export function useCatalog(
  selectedGenre: string,
  mediaType: MediaTypeFilter,
  sort: SortOption
) {
  const [state, setState] = useState<UseCatalogState>({
    catalog: null,
    isLoading: true,
    error: null,
  });

  const load = useCallback(async (forceRefresh = false) => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      const catalog = await fetchCatalog(forceRefresh);
      setState({ catalog, isLoading: false, error: null });
    } catch (err) {
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error: (err as Error).message || 'Unable to load movies and series.',
      }));
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const genres: GenreSummary[] = useMemo(() => {
    if (!state.catalog) return [];
    const byGenreEntries = Object.entries(state.catalog.sections.byGenre ?? {});
    const genreList: GenreSummary[] = byGenreEntries
      .map(([name, items]) => ({
        id: name,
        label: name,
        count: items.length,
      }))
      .sort((a, b) => b.count - a.count);

    return [
      { id: 'all', label: 'All Titles', count: state.catalog.all.length },
      { id: 'trending', label: 'Trending', count: state.catalog.sections.trending.length },
      ...genreList,
    ];
  }, [state.catalog]);

  const filteredAll = useMemo(() => {
    if (!state.catalog) return [];

    let pool: Movie[];
    if (selectedGenre === 'all') {
      pool = state.catalog.all;
    } else if (selectedGenre === 'trending') {
      pool = state.catalog.sections.trending;
    } else if (state.catalog.sections.byGenre[selectedGenre]) {
      pool = state.catalog.sections.byGenre[selectedGenre];
    } else {
      const lower = selectedGenre.toLowerCase();
      pool = state.catalog.all.filter((m) =>
        m.genres.some((g) => g.toLowerCase() === lower)
      );
    }

    if (mediaType !== 'all') {
      pool = pool.filter((m) => m.type === mediaType);
    }

    if (sort === 'featured') return pool;

    const sorted = [...pool];
    if (sort === 'match') {
      sorted.sort((a, b) => b.matchScore - a.matchScore);
    } else if (sort === 'newest') {
      sorted.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
    } else if (sort === 'title') {
      sorted.sort((a, b) => a.title.localeCompare(b.title));
    }
    return sorted;
  }, [state.catalog, selectedGenre, mediaType, sort]);

  const spotlights = useMemo(() => {
    if (!state.catalog) return [];
    const seen = new Set<string>();
    const pickFrom = (candidates: Movie[], limit: number): Movie[] => {
      const picked: Movie[] = [];
      for (const item of candidates) {
        if (picked.length >= limit) break;
        if (!item?.id || seen.has(item.id)) continue;
        if (!item.backdropUrl && !item.posterUrl) continue;
        seen.add(item.id);
        picked.push(item);
      }
      return picked;
    };

    const amd1Pool = [
      ...(state.catalog.hero ? [state.catalog.hero] : []),
      ...(state.catalog.tvHero ? [state.catalog.tvHero] : []),
      ...state.catalog.sections.trending.filter((m) => m.sourceKind !== 'amd2' && m.sourceKind !== 'axis'),
      ...state.catalog.sections.movies.filter((m) => m.sourceKind !== 'amd2' && m.sourceKind !== 'axis'),
      ...state.catalog.sections.tvShows.filter((m) => m.sourceKind !== 'amd2' && m.sourceKind !== 'axis'),
    ];
    const amd2Pool = state.catalog.all.filter((m) => m.sourceKind === 'amd2');
    const nonTranslatedPool = [
      ...(state.catalog.sections.nonTranslated ?? []),
      ...state.catalog.all.filter((m) => m.sourceKind === 'axis' && !m.isNigerian),
    ];
    const nigerianPool = [
      ...(state.catalog.sections.nigerian ?? []),
      ...state.catalog.all.filter((m) => m.sourceKind === 'axis' && Boolean(m.isNigerian)),
    ];

    const amd1Picks = pickFrom(amd1Pool, 4);
    const amd2Picks = pickFrom(amd2Pool, 4);
    const nonTransPicks = pickFrom(nonTranslatedPool, 3);
    const nigerianPicks = pickFrom(nigerianPool, 2);

    return [...amd1Picks, ...amd2Picks, ...nonTransPicks, ...nigerianPicks];
  }, [state.catalog]);

  return {
    catalog: state.catalog,
    spotlights,
    sections: state.catalog?.sections ?? null,
    genres,
    movies: filteredAll,
    isLoading: state.isLoading,
    error: state.error,
    retry: () => load(true),
  };
}
