import { useEffect, useState } from 'react';

interface NavbarProps {
  favoritesCount: number;
  historyCount: number;
  downloadsCount: number;
  activeView: string;
  onNavigateHome: () => void;
  onNavigateSection: (sectionId: string) => void;
  onOpenSearch: () => void;
  onOpenSports: () => void;
  onOpenHistory: () => void;
  onOpenDownloads: () => void;
  onOpenFavorites: () => void;
}

export function Navbar({
  favoritesCount,
  historyCount,
  downloadsCount,
  activeView,
  onNavigateHome,
  onNavigateSection,
  onOpenSearch,
  onOpenSports,
  onOpenHistory,
  onOpenDownloads,
  onOpenFavorites,
}: NavbarProps) {
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isHome = activeView === 'home';

  return (
    <header
      className={`${
        isHome ? 'fixed top-0 inset-x-0' : 'sticky top-0'
      } z-40 transition-colors duration-200 ${
        isScrolled
          ? 'bg-[#0B0A0C]/92 backdrop-blur-md'
          : isHome
          ? 'bg-gradient-to-b from-[#0B0A0C]/65 to-transparent'
          : 'bg-[#0B0A0C]'
      }`}
    >
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3.5 sm:px-6 sm:py-4 lg:gap-8 lg:px-10">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={onNavigateHome}
          className="font-display text-lg font-semibold tracking-tight text-[#F6F2EC] sm:text-xl whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] rounded-sm drop-shadow-sm"
        >
          Charma Movies
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-4 lg:gap-6 text-sm font-medium text-[#E4DDD5]"
        >
          <button
            type="button"
            onClick={onNavigateHome}
            className={`hover:text-[#F6F2EC] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] rounded-sm drop-shadow-sm ${
              activeView === 'home' ? 'text-[#F6F2EC]' : ''
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('browse')}
            className="hover:text-[#F6F2EC] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] rounded-sm drop-shadow-sm"
          >
            Browse
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('collections')}
            className="hover:text-[#F6F2EC] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] rounded-sm drop-shadow-sm"
          >
            Collections
          </button>
          <button
            type="button"
            onClick={onOpenSearch}
            className={`hover:text-[#F6F2EC] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] rounded-sm drop-shadow-sm ${
              activeView === 'search' ? 'text-[#FF6B57]' : ''
            }`}
          >
            Search
          </button>
          <button
            type="button"
            onClick={onOpenSports}
            className={`hover:text-[#F6F2EC] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] rounded-sm drop-shadow-sm ${
              activeView === 'sports' ? 'text-[#FF6B57]' : ''
            }`}
          >
            Sports
          </button>
          <button
            type="button"
            onClick={onOpenHistory}
            className={`inline-flex items-center gap-1 hover:text-[#F6F2EC] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] rounded-sm drop-shadow-sm ${
              activeView === 'history' ? 'text-[#FF6B57]' : ''
            }`}
          >
            <span>History</span>
            {historyCount > 0 && (
              <span className="font-mono text-xs text-[#B3ACA3] tabular-nums">
                ({historyCount})
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onOpenDownloads}
            className={`inline-flex items-center gap-1 hover:text-[#F6F2EC] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] rounded-sm drop-shadow-sm ${
              activeView === 'downloads' ? 'text-[#FF6B57]' : ''
            }`}
          >
            <span>Downloads</span>
            {downloadsCount > 0 && (
              <span className="font-mono text-xs text-[#B3ACA3] tabular-nums">
                ({downloadsCount})
              </span>
            )}
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenFavorites}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#FF6B57] px-3.5 py-2 text-xs font-semibold text-[#0B0A0C] transition-colors hover:bg-[#FF806E] active:bg-[#E85744] sm:px-4 sm:text-sm whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0A0C]"
          >
            <span>Favorites</span>
            {favoritesCount > 0 && (
              <span className="font-mono text-xs font-semibold tabular-nums">
                ({favoritesCount})
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Strip */}
      <nav
        aria-label="Mobile Navigation"
        className="cinema-rail-scroll flex items-center gap-2 overflow-x-auto px-4 pb-2.5 md:hidden"
      >
        <button
          type="button"
          onClick={onNavigateHome}
          className={`inline-flex min-h-[34px] shrink-0 items-center rounded-lg border px-3 py-1 text-xs font-medium backdrop-blur-sm whitespace-nowrap cursor-pointer ${
            activeView === 'home'
              ? 'border-[#FF6B57] bg-[#FF6B57]/20 text-[#F6F2EC]'
              : 'border-[#F6F2EC]/18 bg-[#0B0A0C]/55 text-[#E4DDD5]'
          }`}
        >
          Home
        </button>
        <button
          type="button"
          onClick={onOpenSearch}
          className={`inline-flex min-h-[34px] shrink-0 items-center rounded-lg border px-3 py-1 text-xs font-medium backdrop-blur-sm whitespace-nowrap cursor-pointer ${
            activeView === 'search'
              ? 'border-[#FF6B57] bg-[#FF6B57]/20 text-[#FF806E]'
              : 'border-[#F6F2EC]/18 bg-[#0B0A0C]/55 text-[#E4DDD5]'
          }`}
        >
          Search
        </button>
        <button
          type="button"
          onClick={onOpenSports}
          className={`inline-flex min-h-[34px] shrink-0 items-center rounded-lg border px-3 py-1 text-xs font-medium backdrop-blur-sm whitespace-nowrap cursor-pointer ${
            activeView === 'sports'
              ? 'border-[#FF6B57] bg-[#FF6B57]/20 text-[#FF806E]'
              : 'border-[#F6F2EC]/18 bg-[#0B0A0C]/55 text-[#E4DDD5]'
          }`}
        >
          Sports
        </button>
        <button
          type="button"
          onClick={onOpenHistory}
          className={`inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border px-3 py-1 text-xs font-medium backdrop-blur-sm whitespace-nowrap cursor-pointer ${
            activeView === 'history'
              ? 'border-[#FF6B57] bg-[#FF6B57]/20 text-[#FF806E]'
              : 'border-[#F6F2EC]/18 bg-[#0B0A0C]/55 text-[#E4DDD5]'
          }`}
        >
          <span>History</span>
          {historyCount > 0 && (
            <span className="font-mono text-[11px] tabular-nums">({historyCount})</span>
          )}
        </button>
        <button
          type="button"
          onClick={onOpenDownloads}
          className={`inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border px-3 py-1 text-xs font-medium backdrop-blur-sm whitespace-nowrap cursor-pointer ${
            activeView === 'downloads'
              ? 'border-[#FF6B57] bg-[#FF6B57]/20 text-[#FF806E]'
              : 'border-[#F6F2EC]/18 bg-[#0B0A0C]/55 text-[#E4DDD5]'
          }`}
        >
          <span>Downloads</span>
          {downloadsCount > 0 && (
            <span className="font-mono text-[11px] tabular-nums">({downloadsCount})</span>
          )}
        </button>
      </nav>
    </header>
  );
}
