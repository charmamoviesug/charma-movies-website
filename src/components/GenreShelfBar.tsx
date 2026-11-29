import type { GenreSummary } from '../types/movie';

interface GenreShelfBarProps {
  genres: GenreSummary[];
  activeGenre: string;
  onSelectGenre: (genreId: string) => void;
}

export function GenreShelfBar({ genres, activeGenre, onSelectGenre }: GenreShelfBarProps) {
  if (genres.length === 0) return null;

  return (
    <div
      role="tablist"
      aria-label="Filter movies by genre"
      className="cinema-rail-scroll flex items-center gap-2 overflow-x-auto pb-2"
    >
      {genres.map((genre) => {
        const isActive = genre.id === activeGenre;
        return (
          <button
            key={genre.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onSelectGenre(genre.id)}
            className={`inline-flex min-h-[40px] items-center rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] ${
              isActive
                ? 'bg-[#FF6B57] text-[#0B0A0C]'
                : 'border border-[#F6F2EC]/12 bg-[#131115] text-[#D6CFC7] hover:border-[#F6F2EC]/25 hover:text-[#F6F2EC]'
            }`}
          >
            {genre.label}
          </button>
        );
      })}
    </div>
  );
}
