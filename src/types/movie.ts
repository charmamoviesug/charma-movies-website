export type MediaType = 'movie' | 'series';

export type SortOption = 'featured' | 'match' | 'newest' | 'title';

export type MediaTypeFilter = 'all' | 'movie' | 'series';

export type SourceKind = 'amd1' | 'amd2' | 'axis';

export interface VjStreamOption {
  id: string;
  vjName: string;
  videoUrl: string;
  munoId?: number;
  seriesCode?: string;
}

export interface StreamQualityOption {
  resolution: number;
  sizeMb?: number;
  codec?: string;
  url: string;
  downloadUrl?: string;
}

export interface SubtitleTrack {
  id: string;
  lan: string;
  lanName: string;
  url: string;
}

export interface DubOption {
  lanName: string;
  lanCode: string;
  detailPath: string;
}

export interface EpisodeItem {
  id: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  duration: string;
  durationSeconds?: number;
  synopsis: string;
  thumbnail: string;
  videoUrl: string;
  downloadUrl?: string;
  vjName?: string;
}

export interface Movie {
  id: string;
  tmdbId?: number;
  title: string;
  type: MediaType;
  year: number | null;
  ageRating: string;
  quality: string;
  durationOrSeasons: string;
  genres: string[];
  synopsis: string;
  tagline?: string;
  matchScore: number;
  posterUrl: string | null;
  backdropUrl: string | null;
  cast: string[];
  director?: string;
  trailerKey?: string | null;
  trailerUrl?: string | null;
  isOriginal: boolean;
  isTrending: boolean;
  releaseDate: string;
  videoUrl: string | null;
  downloadUrl?: string | null;
  vjName?: string | null;
  munoId?: number;
  seriesCode?: string;
  vjStreams: VjStreamOption[];
  seasonsCount?: number;
  episodes?: EpisodeItem[];
  similarMovies?: Movie[];
  sourceKind?: SourceKind;
  rawId?: string;
  detailPath?: string;
  serverLabel?: 'AMD SERVER 1' | 'AMD SERVER 2';
  showServerBadge?: boolean;
  isTranslated?: boolean;
  isNigerian?: boolean;
  country?: string;
  qualities?: StreamQualityOption[];
  captions?: SubtitleTrack[];
  dubs?: DubOption[];
  hasPlayableStream?: boolean;
}

export interface CatalogSections {
  trending: Movie[];
  top10: Movie[];
  tvShows: Movie[];
  movies: Movie[];
  upcoming: Movie[];
  nonTranslated?: Movie[];
  nigerian?: Movie[];
  byGenre: Record<string, Movie[]>;
}

export interface CatalogResponse {
  hero: Movie | null;
  tvHero: Movie | null;
  all: Movie[];
  sections: CatalogSections;
  cachedAt: string;
}

export interface GenreSummary {
  id: string;
  label: string;
  count: number;
}

export interface MovieDetailResponse {
  movie: Movie;
}

export interface SeasonEpisodesResponse {
  episodes: EpisodeItem[];
}

export interface MovieSearchResponse {
  query: string;
  type: MediaTypeFilter;
  results: Movie[];
  total: number;
}

export interface ResolvedStreamResponse {
  streamUrl: string | null;
  downloadUrl: string | null;
  qualities?: StreamQualityOption[];
  captions?: SubtitleTrack[];
}
