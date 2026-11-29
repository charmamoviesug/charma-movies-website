import { ArrowUpRight } from 'lucide-react';

interface CuratedCollection {
  id: string;
  genreId: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  imageAlt: string;
}

const CURATED_COLLECTIONS: CuratedCollection[] = [
  {
    id: 'thrillers',
    genreId: 'Thriller',
    title: 'Crime & Thrillers',
    subtitle: 'High-tension neo-noir, crime investigations, and edge-of-seat suspense.',
    imageUrl: '/src/assets/images/collection_noir_thriller_1795895526552.jpg',
    imageAlt: 'Rain-slicked city street with red neon reflection',
  },
  {
    id: 'scifi',
    genreId: 'Sci-Fi',
    title: 'Sci-Fi & Adventure',
    subtitle: 'Monumental science fiction, cosmic journeys, and visionary worlds.',
    imageUrl: '/src/assets/images/collection_scifi_odyssey_1795895527599.jpg',
    imageAlt: 'Desert observatory under twilight sky',
  },
  {
    id: 'documentary',
    genreId: 'Documentary',
    title: 'Documentaries',
    subtitle: 'Real-world stories, investigative features, and historical portraits.',
    imageUrl: '/src/assets/images/collection_doc_archive_1795895528336.jpg',
    imageAlt: 'Vintage film editing flatbed under warm lamp',
  },
];

interface CuratedEditorialSectionProps {
  activeGenre: string;
  onSelectGenre: (genreId: string) => void;
}

export function CuratedEditorialSection({
  activeGenre,
  onSelectGenre,
}: CuratedEditorialSectionProps) {
  return (
    <section id="collections" className="border-t border-[#F6F2EC]/10 bg-[#0B0A0C]">
      <div className="mx-auto max-w-[1440px] px-6 py-14 lg:px-10 lg:py-16">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#FF6B57]">Collections</p>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#F6F2EC] sm:text-3xl">
              Featured Genres
            </h2>
          </div>
          <p className="max-w-md text-sm text-[#B3ACA3]">
            Select a collection below to filter movies and series by genre.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {CURATED_COLLECTIONS.map((item) => {
            const isSelected = activeGenre === item.genreId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectGenre(item.genreId);
                  document.getElementById('browse')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className={`group overflow-hidden rounded-2xl border text-left transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] ${
                  isSelected
                    ? 'border-[#FF6B57] bg-[#131115]'
                    : 'border-[#F6F2EC]/10 bg-[#131115] hover:border-[#F6F2EC]/25'
                }`}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#1A171D]">
                  <img
                    src={item.imageUrl}
                    alt={item.imageAlt}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#0B0A0C]/80 via-[#0B0A0C]/20 to-transparent"
                  />
                </div>

                <div className="flex items-start justify-between gap-4 p-5">
                  <div className="space-y-1.5">
                    <h3 className="font-display text-lg font-semibold text-[#F6F2EC]">
                      {item.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-[#B3ACA3]">{item.subtitle}</p>
                  </div>
                  <ArrowUpRight
                    className="mt-1 h-5 w-5 shrink-0 text-[#8B8379] transition-colors group-hover:text-[#FF6B57]"
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
