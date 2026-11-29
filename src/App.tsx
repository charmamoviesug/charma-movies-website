import { useEffect, useMemo, useRef, useState } from 'react';
import { CommunityWelcomeModal } from './components/CommunityWelcomeModal';
import { CuratedEditorialSection } from './components/CuratedEditorialSection';
import { DownloadProgressToast } from './components/DownloadProgressToast';
import { DownloadsPage } from './components/DownloadsPage';
import { FavoritesPage } from './components/FavoritesPage';
import { Footer, type LegalPageKind } from './components/Footer';
import { GenreShelfBar } from './components/GenreShelfBar';
import { HeroShowcase } from './components/HeroShowcase';
import { HistoryPage } from './components/HistoryPage';
import { HomeSportsSection } from './components/HomeSportsSection';
import { LegalPage } from './components/LegalPage';
import { MovieDetailPage, type PlayerLaunchPayload } from './components/MovieDetailPage';
import { MovieGrid } from './components/MovieGrid';
import { MovieRow } from './components/MovieRow';
import { Navbar } from './components/Navbar';
import { PlayerPage } from './components/PlayerPage';
import { ReportIssuePage } from './components/ReportIssuePage';
import { ResolutionDownloadModal } from './components/ResolutionDownloadModal';
import { SearchCommandBar } from './components/SearchCommandBar';
import { SearchPage } from './components/SearchPage';
import { ShareModal } from './components/ShareModal';
import { SportsPage } from './components/SportsPage';
import { TrailerPage } from './components/TrailerPage';
import { useCatalog } from './hooks/useCatalog';
import { useMovieSearch } from './hooks/useMovieSearch';
import { useWatchHistory } from './hooks/useWatchHistory';
import { useWatchlist } from './hooks/useWatchlist';
import { subscribeDownloads, type DownloadItem } from './services/downloadManager';
import {
  fetchMovieDetails,
  resolveAndDownloadMovie,
  resolveStreamForTitle,
  triggerFileDownload,
} from './services/movieApi';
import type {
  EpisodeItem,
  MediaTypeFilter,
  Movie,
  SortOption,
  StreamQualityOption,
} from './types/movie';
import type { SportsMatch } from './types/sports';

type AppView =
  | 'home'
  | 'search'
  | 'sports'
  | 'history'
  | 'downloads'
  | 'favorites'
  | 'detail'
  | 'player'
  | 'trailer'
  | 'report'
  | 'privacy'
  | 'dmca'
  | 'disclaimer';

interface DownloadModalState {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  filenameBase: string;
  movie?: Movie;
  episode?: EpisodeItem;
  qualities: StreamQualityOption[];
  isLoading: boolean;
  error: string | null;
}

const INITIAL_MODAL_STATE: DownloadModalState = {
  isOpen: false,
  title: '',
  qualities: [],
  isLoading: false,
  error: null,
  filenameBase: '',
};

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [returnView, setReturnView] = useState<AppView>('home');
  const [selectedGenre, setSelectedGenre] = useState<string>('all');
  const [mediaType, setMediaType] = useState<MediaTypeFilter>('all');
  const [sort, setSort] = useState<SortOption>('featured');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeMovie, setActiveMovie] = useState<Movie | null>(null);
  const [playerLaunch, setPlayerLaunch] = useState<PlayerLaunchPayload | null>(null);
  const [downloadModal, setDownloadModal] = useState<DownloadModalState>(INITIAL_MODAL_STATE);
  const [shareMovie, setShareMovie] = useState<Movie | null>(null);
  const [showWelcomeModal, setShowWelcomeModal] = useState<boolean>(true);
  const [initialSportsMatch, setInitialSportsMatch] = useState<SportsMatch | null>(null);
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);

  useEffect(() => {
    return subscribeDownloads(setDownloads);
  }, []);

  const deepLinkAppliedRef = useRef<boolean>(false);

  const catalogState = useCatalog(selectedGenre, mediaType, sort);
  const searchState = useMovieSearch(searchQuery, mediaType);
  const { watchlist, isSaved, toggleSave, removeFromWatchlist, clearWatchlist } = useWatchlist();
  const { history, recordProgress, getResumeTime, removeFromHistory, clearHistory } =
    useWatchHistory();

  const server2Showcase = useMemo(
    () =>
      (catalogState.catalog?.all ?? [])
        .filter((m) => m.sourceKind === 'amd2')
        .slice(0, 24),
    [catalogState.catalog]
  );

  // Support opening shared ?title=<id> or ?page=<legal|sports> links
  useEffect(() => {
    if (deepLinkAppliedRef.current || !catalogState.catalog) return;
    const params = new URLSearchParams(window.location.search);
    const sharedId = params.get('title');
    const sharedType = params.get('type') === 'series' ? 'series' : 'movie';
    const pageParam = params.get('page');
    deepLinkAppliedRef.current = true;

    if (pageParam === 'privacy' || pageParam === 'dmca' || pageParam === 'disclaimer') {
      setView(pageParam);
    } else if (pageParam === 'sports') {
      setView('sports');
    } else if (sharedId) {
      const match = catalogState.catalog.all.find((m) => m.id === sharedId);
      if (match) {
        setActiveMovie(match);
        setView('detail');
      } else {
        const stub: Movie = {
          id: sharedId,
          type: sharedType,
          title: 'Loading title…',
          year: null,
          ageRating: 'PG-13',
          quality: 'HD',
          durationOrSeasons: sharedType === 'series' ? 'Series' : 'Feature',
          synopsis: '',
          genres: [],
          matchScore: 95,
          posterUrl: null,
          backdropUrl: null,
          cast: [],
          isOriginal: false,
          isTrending: false,
          releaseDate: '',
          videoUrl: null,
          vjStreams: [],
          detailPath: sharedId.startsWith('ax_') ? sharedId.slice(3) : undefined,
        };
        void fetchMovieDetails(stub)
          .then((resolved) => {
            if (resolved && resolved.title && resolved.title !== 'Loading title…') {
              setActiveMovie(resolved);
              setView('detail');
            }
          })
          .catch(() => {
            // Leave on home if shared ID cannot be resolved
          });
      }
    }
  }, [catalogState.catalog]);

  const navigateHome = () => {
    setInitialSportsMatch(null);
    setView('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateSection = (sectionId: string) => {
    setInitialSportsMatch(null);
    setView('home');
    window.setTimeout(() => {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const openDetails = (movie: Movie) => {
    if (
      view === 'home' ||
      view === 'search' ||
      view === 'favorites' ||
      view === 'history' ||
      view === 'downloads'
    ) {
      setReturnView(view);
    }
    setActiveMovie(movie);
    setView('detail');
  };

  const openPlayerScreen = (payload: PlayerLaunchPayload) => {
    if (
      view === 'home' ||
      view === 'search' ||
      view === 'favorites' ||
      view === 'history' ||
      view === 'downloads'
    ) {
      setReturnView(view);
    }
    const resumeSeconds =
      payload.initialTimeSeconds !== undefined
        ? payload.initialTimeSeconds
        : getResumeTime(payload.movie.id, payload.episode?.id);
    setActiveMovie(payload.movie);
    setPlayerLaunch({ ...payload, initialTimeSeconds: resumeSeconds });
    setView('player');
  };

  const playMovie = (movie: Movie) => {
    openPlayerScreen({ movie });
  };

  const handleRequestDownload = async (
    movie: Movie,
    episode?: EpisodeItem,
    preloadedQualities?: StreamQualityOption[]
  ) => {
    if (movie.isTranslated !== false) {
      await resolveAndDownloadMovie(movie);
      return;
    }

    const subtitle = episode
      ? `S${String(episode.seasonNumber).padStart(2, '0')} E${String(
          episode.episodeNumber
        ).padStart(2, '0')}`
      : undefined;
    const filenameBase = episode
      ? `${movie.title}_S${episode.seasonNumber}_E${episode.episodeNumber}`
      : movie.title;

    if (preloadedQualities && preloadedQualities.length > 0 && !episode) {
      setDownloadModal({
        isOpen: true,
        title: movie.title,
        subtitle,
        filenameBase,
        movie,
        episode,
        qualities: preloadedQualities,
        isLoading: false,
        error: null,
      });
      return;
    }

    setDownloadModal({
      isOpen: true,
      title: movie.title,
      subtitle,
      filenameBase,
      movie,
      episode,
      qualities: [],
      isLoading: true,
      error: null,
    });

    try {
      const resolved = await resolveStreamForTitle({
        id: movie.id,
        type: movie.type,
        detailPath: movie.detailPath,
        season: episode
          ? episode.seasonNumber
          : movie.type === 'series'
          ? 1
          : undefined,
        episode: episode
          ? episode.episodeNumber
          : movie.type === 'series'
          ? 1
          : undefined,
      });

      const list = resolved.qualities ?? [];
      if (list.length === 0 && (resolved.downloadUrl || resolved.streamUrl)) {
        const fallbackUrl = resolved.downloadUrl ?? resolved.streamUrl!;
        list.push({
          resolution: 480,
          url: fallbackUrl,
          downloadUrl: fallbackUrl,
        });
      }

      setDownloadModal((prev) => ({
        ...prev,
        qualities: list,
        isLoading: false,
        error: list.length === 0 ? 'No downloadable resolutions available right now.' : null,
      }));
    } catch (err) {
      setDownloadModal((prev) => ({
        ...prev,
        isLoading: false,
        error: (err as Error).message || 'Unable to load available resolutions.',
      }));
    }
  };

  const openSearchScreen = () => {
    setInitialSportsMatch(null);
    setView('search');
  };

  const openSportsScreen = (match?: SportsMatch | null) => {
    setInitialSportsMatch(match ?? null);
    setView('sports');
  };

  const openHistoryScreen = () => {
    setInitialSportsMatch(null);
    setView('history');
  };

  const openDownloadsScreen = () => {
    setInitialSportsMatch(null);
    setView('downloads');
  };

  const openFavoritesScreen = () => {
    setInitialSportsMatch(null);
    setView('favorites');
  };

  const openLegalScreen = (kind: LegalPageKind) => {
    setInitialSportsMatch(null);
    setView(kind);
  };

  const handleResetFilters = () => {
    setSelectedGenre('all');
    setMediaType('all');
    setSort('featured');
  };

  const activeGenreLabel =
    catalogState.genres.find((g) => g.id === selectedGenre)?.label ?? 'All Titles';

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0A0C] text-[#F6F2EC]">
      <Navbar
        favoritesCount={watchlist.length}
        historyCount={history.length}
        downloadsCount={downloads.length}
        activeView={view}
        onNavigateHome={navigateHome}
        onNavigateSection={navigateSection}
        onOpenSearch={openSearchScreen}
        onOpenSports={() => openSportsScreen(null)}
        onOpenHistory={openHistoryScreen}
        onOpenDownloads={openDownloadsScreen}
        onOpenFavorites={openFavoritesScreen}
      />

      <main className="flex-1">
        {view === 'home' && (
          <>
            <HeroShowcase
              spotlights={catalogState.spotlights}
              isLoading={catalogState.isLoading}
              onPlayMovie={playMovie}
              onSelectMovie={openDetails}
            />

            {/* Poster Rails */}
            {(catalogState.isLoading || catalogState.sections) && (
              <section
                id="shelves"
                className="mx-auto max-w-[1440px] space-y-12 px-4 pt-10 pb-4 sm:px-6 sm:pt-12 lg:px-10"
              >
                <HomeSportsSection
                  onOpenMatch={(match) => openSportsScreen(match)}
                  onOpenSportsScreen={() => openSportsScreen(null)}
                />

                <MovieRow
                  title="Trending Now"
                  subtitle="Popular movies and series viewers are watching right now"
                  movies={(catalogState.sections?.trending ?? []).slice(0, 10)}
                  ranked
                  isLoading={catalogState.isLoading && !catalogState.sections}
                  isSaved={isSaved}
                  onSelectMovie={openDetails}
                  onPlayMovie={playMovie}
                  onDownloadMovie={(m) => void handleRequestDownload(m)}
                  onToggleSave={toggleSave}
                />

                <MovieRow
                  title="Popular Movies"
                  subtitle="Full-length feature films ready to watch or download"
                  movies={(catalogState.sections?.movies ?? []).slice(0, 24)}
                  isLoading={catalogState.isLoading && !catalogState.sections}
                  isSaved={isSaved}
                  onSelectMovie={openDetails}
                  onPlayMovie={playMovie}
                  onDownloadMovie={(m) => void handleRequestDownload(m)}
                  onToggleSave={toggleSave}
                />

                <MovieRow
                  title="Popular Series"
                  subtitle="Multi-season series with numbered episodes"
                  movies={(catalogState.sections?.tvShows ?? []).slice(0, 24)}
                  isLoading={catalogState.isLoading && !catalogState.sections}
                  isSaved={isSaved}
                  onSelectMovie={openDetails}
                  onPlayMovie={playMovie}
                  onDownloadMovie={(m) => void handleRequestDownload(m)}
                  onToggleSave={toggleSave}
                />

                {server2Showcase.length > 0 && (
                  <MovieRow
                    title="Translated Server 2 Releases"
                    subtitle="Luganda translated movies and series with pause and resume downloads"
                    movies={server2Showcase}
                    isSaved={isSaved}
                    onSelectMovie={openDetails}
                    onPlayMovie={playMovie}
                    onDownloadMovie={(m) => void handleRequestDownload(m)}
                    onToggleSave={toggleSave}
                  />
                )}

                {(catalogState.sections?.nigerian?.length ?? 0) > 0 && (
                  <MovieRow
                    title="Nigerian Cinema (Nollywood)"
                    subtitle="Original Nigerian movies ready to stream and download"
                    movies={(catalogState.sections?.nigerian ?? []).slice(0, 24)}
                    isSaved={isSaved}
                    onSelectMovie={openDetails}
                    onPlayMovie={playMovie}
                    onDownloadMovie={(m) => void handleRequestDownload(m)}
                    onToggleSave={toggleSave}
                  />
                )}

                {(catalogState.sections?.nonTranslated?.length ?? 0) > 0 && (
                  <MovieRow
                    title="Original & Non-Translated Releases"
                    subtitle="International releases in their original audio with subtitles"
                    movies={(catalogState.sections?.nonTranslated ?? []).slice(0, 24)}
                    isSaved={isSaved}
                    onSelectMovie={openDetails}
                    onPlayMovie={playMovie}
                    onDownloadMovie={(m) => void handleRequestDownload(m)}
                    onToggleSave={toggleSave}
                  />
                )}
              </section>
            )}

            {/* Browse Section (No Search Input on Home Screen) */}
            <section id="browse" className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 sm:py-12 lg:px-10 lg:py-16">
              <div className="mb-8 space-y-6">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-[#FF6B57]">Full Library</p>
                  <h2 className="font-display text-2xl font-semibold tracking-tight text-[#F6F2EC] sm:text-3xl">
                    Browse Movies &amp; Series
                  </h2>
                </div>

                <SearchCommandBar
                  query={searchQuery}
                  onQueryChange={setSearchQuery}
                  mediaType={mediaType}
                  onMediaTypeChange={setMediaType}
                  sort={sort}
                  onSortChange={setSort}
                  isSearchActive={false}
                  isSearching={false}
                  showSearchInput={false}
                  activeGenreLabel={activeGenreLabel}
                />

                <GenreShelfBar
                  genres={catalogState.genres}
                  activeGenre={selectedGenre}
                  onSelectGenre={setSelectedGenre}
                />
              </div>

              <MovieGrid
                movies={catalogState.movies}
                isLoading={catalogState.isLoading}
                error={catalogState.error}
                isSearchActive={false}
                isSaved={isSaved}
                onSelectMovie={openDetails}
                onPlayMovie={playMovie}
                onDownloadMovie={(m) => void handleRequestDownload(m)}
                onToggleSave={toggleSave}
                onRetry={catalogState.retry}
                onResetFilters={handleResetFilters}
              />
            </section>

            <CuratedEditorialSection
              activeGenre={selectedGenre}
              onSelectGenre={setSelectedGenre}
            />
          </>
        )}

        {view === 'search' && (
          <SearchPage
            query={searchQuery}
            onQueryChange={setSearchQuery}
            mediaType={mediaType}
            onMediaTypeChange={setMediaType}
            results={searchState.results}
            isSearching={searchState.isSearching}
            isSearchActive={searchState.isSearchActive}
            error={searchState.error}
            isSaved={isSaved}
            onSelectMovie={openDetails}
            onPlayMovie={playMovie}
            onDownloadMovie={(m) => void handleRequestDownload(m)}
            onToggleSave={toggleSave}
            onRetry={searchState.retrySearch}
            onBack={navigateHome}
          />
        )}

        {view === 'sports' && (
          <SportsPage initialMatch={initialSportsMatch} onBack={navigateHome} />
        )}

        {view === 'history' && (
          <HistoryPage
            history={history}
            onBack={navigateHome}
            onResumeEntry={(entry) =>
              openPlayerScreen({
                movie: entry.movie,
                episode: entry.episode ?? null,
                initialTimeSeconds: entry.progressSeconds,
              })
            }
            onSelectMovie={openDetails}
            onRemove={removeFromHistory}
            onClearAll={clearHistory}
          />
        )}

        {view === 'downloads' && (
          <DownloadsPage
            downloads={downloads}
            onBack={navigateHome}
            onSelectMovie={openDetails}
          />
        )}

        {view === 'favorites' && (
          <FavoritesPage
            watchlist={watchlist}
            onBack={navigateHome}
            onSelectMovie={openDetails}
            onPlayMovie={playMovie}
            onDownloadMovie={(m) => void handleRequestDownload(m)}
            onRemove={removeFromWatchlist}
            onClearAll={clearWatchlist}
          />
        )}

        {view === 'detail' && activeMovie && (
          <MovieDetailPage
            movie={activeMovie}
            isSaved={isSaved}
            onBack={() => setView(returnView)}
            onSelectMovie={(nextMovie) => {
              setActiveMovie(nextMovie);
            }}
            onToggleSave={toggleSave}
            onOpenPlayer={openPlayerScreen}
            onRequestDownload={(m, ep, preloaded) =>
              void handleRequestDownload(m, ep, preloaded)
            }
            onOpenTrailer={(enrichedMovie) => {
              setActiveMovie(enrichedMovie);
              setView('trailer');
            }}
            onOpenShare={(enrichedMovie) => setShareMovie(enrichedMovie)}
            onOpenReport={(enrichedMovie) => {
              setActiveMovie(enrichedMovie);
              setView('report');
            }}
          />
        )}

        {view === 'player' && activeMovie && (
          <PlayerPage
            movie={playerLaunch?.movie ?? activeMovie}
            initialEpisode={playerLaunch?.episode}
            initialStreamUrl={playerLaunch?.streamUrl}
            initialDownloadUrl={playerLaunch?.downloadUrl}
            initialQualities={playerLaunch?.qualities}
            initialCaptions={playerLaunch?.captions}
            initialTimeSeconds={playerLaunch?.initialTimeSeconds ?? 0}
            onSaveProgress={(m, currentTime, duration, ep) =>
              recordProgress(m, currentTime, duration, ep)
            }
            onRequestDownload={(m, ep, preloaded) =>
              void handleRequestDownload(m, ep, preloaded)
            }
            onClose={() => setView('detail')}
          />
        )}

        {view === 'trailer' && activeMovie && (
          <TrailerPage
            movie={activeMovie}
            onWatchFullStream={(enrichedMovie) => {
              openPlayerScreen({ movie: enrichedMovie });
            }}
            onClose={() => setView('detail')}
          />
        )}

        {view === 'report' && activeMovie && (
          <ReportIssuePage movie={activeMovie} onBack={() => setView('detail')} />
        )}

        {(view === 'privacy' || view === 'dmca' || view === 'disclaimer') && (
          <LegalPage
            kind={view}
            onBack={navigateHome}
            onSwitchLegal={openLegalScreen}
          />
        )}
      </main>

      <Footer onOpenLegal={openLegalScreen} onNavigateHome={navigateHome} />

      <ResolutionDownloadModal
        isOpen={downloadModal.isOpen}
        title={downloadModal.title}
        subtitle={downloadModal.subtitle}
        qualities={downloadModal.qualities}
        isLoading={downloadModal.isLoading}
        error={downloadModal.error}
        onSelectQuality={(quality) => {
          const url = quality.downloadUrl ?? quality.url;
          const modalMovie = downloadModal.movie;
          const modalEp = downloadModal.episode;
          const qualityLabel = `${quality.resolution}p`;
          const subLabel = downloadModal.subtitle
            ? `${downloadModal.subtitle} · ${qualityLabel}`
            : qualityLabel;
          triggerFileDownload(
            url,
            `${downloadModal.filenameBase}_${quality.resolution}p`,
            {
              resumable: true,
              movie: modalMovie,
              subtitle: subLabel,
              sourceMeta: modalMovie
                ? {
                    movieId: modalMovie.id,
                    type: modalMovie.type,
                    detailPath: modalMovie.detailPath,
                    season: modalEp?.seasonNumber ?? (modalMovie.type === 'series' ? 1 : undefined),
                    episode: modalEp?.episodeNumber ?? (modalMovie.type === 'series' ? 1 : undefined),
                    resolution: quality.resolution,
                  }
                : undefined,
            }
          );
          setDownloadModal(INITIAL_MODAL_STATE);
        }}
        onClose={() => setDownloadModal(INITIAL_MODAL_STATE)}
      />

      <ShareModal
        isOpen={Boolean(shareMovie)}
        movie={shareMovie}
        onClose={() => setShareMovie(null)}
      />

      <CommunityWelcomeModal
        isOpen={showWelcomeModal}
        onClose={() => setShowWelcomeModal(false)}
      />

      <DownloadProgressToast />
    </div>
  );
}
