import { useCallback, useEffect, useState } from 'react';
import { fetchMovieDetails, fetchSeasonEpisodes } from '../services/movieApi';
import type { EpisodeItem, Movie } from '../types/movie';

export function useMovieDetails(selectedMovie: Movie | null) {
  const [movie, setMovie] = useState<Movie | null>(selectedMovie);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [episodes, setEpisodes] = useState<EpisodeItem[]>(selectedMovie?.episodes ?? []);
  const [activeSeason, setActiveSeason] = useState<number>(1);
  const [isLoadingSeason, setIsLoadingSeason] = useState(false);

  useEffect(() => {
    setMovie(selectedMovie);
    setEpisodes(selectedMovie?.episodes ?? []);
    setActiveSeason(1);

    if (!selectedMovie) {
      setIsLoadingDetails(false);
      return;
    }

    const controller = new AbortController();
    setIsLoadingDetails(true);

    fetchMovieDetails(selectedMovie, controller.signal)
      .then((enriched) => {
        setMovie(enriched);
        if (enriched.episodes && enriched.episodes.length > 0) {
          if (enriched.sourceKind === 'amd2') {
            const firstSeason = Math.min(
              ...enriched.episodes.map((ep) => ep.seasonNumber || 1)
            );
            setActiveSeason(firstSeason);
            setEpisodes(
              enriched.episodes.filter((ep) => ep.seasonNumber === firstSeason)
            );
          } else {
            setEpisodes(enriched.episodes);
          }
        }
        setIsLoadingDetails(false);
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') {
          setIsLoadingDetails(false);
        }
      });

    return () => controller.abort();
  }, [selectedMovie]);

  const selectSeason = useCallback(
    async (seasonNumber: number) => {
      if (!movie) return;
      if (movie.sourceKind === 'amd2' && movie.episodes) {
        setActiveSeason(seasonNumber);
        setEpisodes(
          movie.episodes.filter((ep) => ep.seasonNumber === seasonNumber)
        );
        return;
      }

      if (!movie.tmdbId && !movie.detailPath) return;
      setActiveSeason(seasonNumber);
      setIsLoadingSeason(true);
      try {
        const loaded = await fetchSeasonEpisodes(
          movie.tmdbId,
          seasonNumber,
          movie.backdropUrl,
          movie.seriesCode,
          movie.detailPath
        );
        setEpisodes(loaded);
      } catch {
        // Keep current episodes if season load fails
      } finally {
        setIsLoadingSeason(false);
      }
    },
    [movie]
  );

  return {
    movie,
    isLoadingDetails,
    episodes,
    activeSeason,
    isLoadingSeason,
    selectSeason,
  };
}
