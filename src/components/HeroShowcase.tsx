import { ChevronLeft, ChevronRight, Info, Play } from 'lucide-react';
import { useEffect, useState, type SyntheticEvent } from 'react';
import type { Movie } from '../types/movie';

interface HeroShowcaseProps {
  spotlights: Movie[];
  isLoading?: boolean;
  onPlayMovie: (movie: Movie) => void;
  onSelectMovie: (movie: Movie) => void;
}

type ArtworkMode = 'full' | 'framed-landscape' | 'framed-portrait';

const FALLBACK_HERO_IMAGE = '/src/assets/images/hero_cinema_screening_1795895526670.jpg';

export function HeroShowcase({
  spotlights,
  isLoading = false,
  onPlayMovie,
  onSelectMovie,
}: HeroShowcaseProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [imgError, setImgError] = useState(false);

  const items = spotlights.slice(0, 13);
  const current = items[activeIndex] ?? items[0] ?? null;

  const isPosterOnlyFallback = Boolean(
    current && (!current.backdropUrl || current.backdropUrl === current.posterUrl)
  );

  const [artworkMode, setArtworkMode] = useState<ArtworkMode>(
    isPosterOnlyFallback ? 'framed-portrait' : 'full'
  );

  useEffect(() => {
    setImgError(false);
    setArtworkMode(isPosterOnlyFallback ? 'framed-portrait' : 'full');
  }, [current?.id, isPosterOnlyFallback]);

  useEffect(() => {
    if (items.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % items.length);
    }, 8500);
    return () => window.clearInterval(timer);
  }, [items.length]);

  const rawBanner = current?.backdropUrl || current?.posterUrl;
  const backdropSrc = !imgError && rawBanner ? rawBanner : FALLBACK_HERO_IMAGE;

  const handleImageLoad = (e: SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) return;

    if (h > w * 1.05) {
      setArtworkMode('framed-portrait');
    } else if (w < 740) {
      setArtworkMode('framed-landscape');
    } else {
      setArtworkMode('full');
    }
  };

  const goPrev = () => {
    if (items.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
  };

  const goNext = () => {
    if (items.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % items.length);
  };

  if (isLoading && items.length === 0) {
    return (
      <section id="top" className="relative w-full border-b border-[#F6F2EC]/10 bg-[#0B0A0C]">
        <div className="mx-auto flex min-h-[460px] max-w-[1440px] flex-col justify-end px-6 py-12 sm:min-h-[520px] lg:min-h-[580px] lg:px-10 lg:py-16">
          <div className="max-w-xl space-y-5">
            <div className="h-4 w-36 animate-pulse rounded bg-[#1A171D]" />
            <div className="h-12 w-3/4 animate-pulse rounded-lg bg-[#1A171D]" />
            <div className="flex gap-3 pt-2">
              <div className="h-12 w-36 animate-pulse rounded-lg bg-[#1A171D]" />
              <div className="h-12 w-32 animate-pulse rounded-lg bg-[#1A171D]" />
            </div>
          </div>
        </div>
      </section>
    );
  }

  const metaParts = [
    current?.type === 'series' ? 'Series' : 'Movie',
    current?.genres[0],
    current?.year ? String(current.year) : undefined,
  ].filter(Boolean);

  const isFramed = artworkMode !== 'full';

  return (
    <section
      id="top"
      className="relative w-full overflow-hidden border-b border-[#F6F2EC]/10 bg-[#0B0A0C]"
    >
      <div className="relative mx-auto min-h-[480px] max-w-[1440px] sm:min-h-[540px] lg:min-h-[600px]">
        {/* Full-Bleed Crisp HD Artwork */}
        {!isFramed && (
          <>
            <img
              key={backdropSrc}
              src={backdropSrc}
              alt={current ? `${current.title} backdrop` : 'Charma Movies featured release'}
              referrerPolicy="no-referrer"
              onLoad={handleImageLoad}
              onError={() => setImgError(true)}
              className="absolute inset-0 h-full w-full object-cover object-[center_22%]"
            />

            {/* Targeted contrast scrims only behind bottom-left text so artwork stays vivid and clear */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[56%] bg-gradient-to-t from-[#0B0A0C] via-[#0B0A0C]/45 to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none hidden sm:block absolute inset-y-0 left-0 w-3/5 bg-gradient-to-r from-[#0B0A0C]/75 via-[#0B0A0C]/25 to-transparent"
            />
          </>
        )}

        {/* Foreground Layout */}
        <div className="relative z-10 flex min-h-[480px] flex-col justify-end px-4 pt-28 pb-10 sm:min-h-[540px] sm:px-6 sm:pt-24 sm:pb-12 lg:min-h-[600px] lg:px-10 lg:pb-16">
          <div
            className={
              isFramed
                ? 'grid grid-cols-1 items-center gap-8 md:grid-cols-12'
                : 'block'
            }
          >
            {/* Title & Actions */}
            <div className={isFramed ? 'max-w-xl space-y-4 md:col-span-6 lg:col-span-6' : 'max-w-xl space-y-4'}>
              {metaParts.length > 0 && (
                <p className="text-xs font-medium text-[#E4DDD5] drop-shadow-sm">
                  {metaParts.join(' · ')}
                </p>
              )}

              <h1
                className="font-display text-3xl font-semibold tracking-tight text-[#F6F2EC] drop-shadow-sm sm:text-5xl lg:text-6xl"
                style={{ textWrap: 'balance' }}
              >
                {current ? current.title : 'Charma Movies'}
              </h1>

              {current && (
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => onPlayMovie(current)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#FF6B57] px-5 py-2.5 text-sm font-semibold text-[#0B0A0C] transition-colors hover:bg-[#FF806E] sm:min-h-[46px] sm:px-6 sm:py-3 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
                  >
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    <span>Watch Now</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectMovie(current)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#F6F2EC]/25 bg-[#131115]/90 px-5 py-2.5 text-sm font-medium text-[#F6F2EC] transition-colors hover:border-[#F6F2EC]/45 hover:bg-[#1A171D] sm:min-h-[46px] sm:py-3 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
                  >
                    <Info className="h-4 w-4 text-[#D6CFC7]" aria-hidden="true" />
                    <span>Details</span>
                  </button>
                </div>
              )}
            </div>

            {/* Sharp True-Aspect Framed Artwork for Portrait or Standard-Res Banners */}
            {isFramed && (
              <div className="flex justify-center md:col-span-6 md:justify-end lg:col-span-6">
                <button
                  type="button"
                  onClick={() => current && onSelectMovie(current)}
                  aria-label={current ? `View ${current.title}` : 'Featured release artwork'}
                  className={`group relative overflow-hidden rounded-2xl border border-[#F6F2EC]/15 bg-[#131115] shadow-2xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] ${
                    artworkMode === 'framed-portrait'
                      ? 'aspect-[2/3] w-[210px] sm:w-[240px] lg:w-[265px]'
                      : 'aspect-video w-full max-w-[620px]'
                  }`}
                >
                  <img
                    key={backdropSrc}
                    src={backdropSrc}
                    alt={current ? `${current.title} featured image` : 'Featured release'}
                    referrerPolicy="no-referrer"
                    onLoad={handleImageLoad}
                    onError={() => setImgError(true)}
                    className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                </button>
              </div>
            )}
          </div>

          {/* 13 Featured Slide Indicators */}
          {items.length > 1 && (
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#F6F2EC]/12 pt-5">
              <div
                role="tablist"
                aria-label="Featured releases"
                className="flex flex-wrap items-center gap-1.5 sm:gap-2"
              >
                {items.map((item, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      role="tab"
                      type="button"
                      aria-selected={isActive}
                      onClick={() => setActiveIndex(idx)}
                      aria-label={`Show ${item.title}`}
                      className="py-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] rounded-sm"
                    >
                      <span
                        aria-hidden="true"
                        className={`block h-1 rounded-full transition-all duration-200 ${
                          isActive
                            ? 'w-9 bg-[#FF6B57]'
                            : 'w-5 bg-[#F6F2EC]/30 hover:bg-[#F6F2EC]/55'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous featured title"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#F6F2EC]/20 bg-[#131115]/90 text-[#D6CFC7] transition-colors hover:border-[#F6F2EC]/40 hover:text-[#F6F2EC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next featured title"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#F6F2EC]/20 bg-[#131115]/90 text-[#D6CFC7] transition-colors hover:border-[#F6F2EC]/40 hover:text-[#F6F2EC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
