import { ChevronLeft, ChevronRight, Info, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Movie } from '../types/movie';

interface HeroShowcaseProps {
  spotlights: Movie[];
  isLoading?: boolean;
  onPlayMovie: (movie: Movie) => void;
  onSelectMovie: (movie: Movie) => void;
}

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

  useEffect(() => {
    setImgError(false);
  }, [current?.id]);

  useEffect(() => {
    if (items.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % items.length);
    }, 8500);
    return () => window.clearInterval(timer);
  }, [items.length]);

  const rawBanner = current?.backdropUrl || current?.posterUrl;
  const backdropSrc = !imgError && rawBanner ? rawBanner : FALLBACK_HERO_IMAGE;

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

  return (
    <section id="top" className="relative w-full overflow-hidden border-b border-[#F6F2EC]/10 bg-[#0B0A0C]">
      <div className="relative mx-auto min-h-[460px] max-w-[1440px] sm:min-h-[520px] lg:min-h-[580px]">
        {/* Full-bleed Backdrop Artwork */}
        <img
          key={backdropSrc}
          src={backdropSrc}
          alt={current ? `${current.title} backdrop` : 'Charma Movies featured release'}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-300"
        />

        {/* Multi-Stop Scrims */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0B0A0C] via-[#0B0A0C]/75 to-transparent"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0B0A0C] via-[#0B0A0C]/25 to-[#0B0A0C]/70"
        />

        {/* Minimal Hero Foreground Content */}
        <div className="relative z-10 flex min-h-[480px] flex-col justify-end px-4 pt-28 pb-10 sm:min-h-[540px] sm:px-6 sm:pt-24 sm:pb-12 lg:min-h-[600px] lg:px-10 lg:pb-16">
          <div className="max-w-xl space-y-4">
            {metaParts.length > 0 && (
              <p className="text-xs font-medium text-[#D6CFC7]">
                {metaParts.join(' · ')}
              </p>
            )}

            <h1
              className="font-display text-3xl font-semibold tracking-tight text-[#F6F2EC] sm:text-5xl lg:text-6xl"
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
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#F6F2EC]/20 bg-[#131115]/80 px-5 py-2.5 text-sm font-medium text-[#F6F2EC] backdrop-blur-md transition-colors hover:border-[#F6F2EC]/40 hover:bg-[#1A171D] sm:min-h-[46px] sm:py-3 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
                >
                  <Info className="h-4 w-4 text-[#D6CFC7]" aria-hidden="true" />
                  <span>Details</span>
                </button>
              </div>
            )}
          </div>

          {/* 13 Featured Slide Indicators (No Numbers) */}
          {items.length > 1 && (
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#F6F2EC]/10 pt-5">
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
                            : 'w-5 bg-[#F6F2EC]/25 hover:bg-[#F6F2EC]/50'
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
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#F6F2EC]/15 bg-[#131115]/80 text-[#D6CFC7] transition-colors hover:border-[#F6F2EC]/35 hover:text-[#F6F2EC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next featured title"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#F6F2EC]/15 bg-[#131115]/80 text-[#D6CFC7] transition-colors hover:border-[#F6F2EC]/35 hover:text-[#F6F2EC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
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
