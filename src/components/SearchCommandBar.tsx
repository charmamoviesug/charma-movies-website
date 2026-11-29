import { Search, X } from 'lucide-react';
import type { RefObject } from 'react';
import type { MediaTypeFilter, SortOption } from '../types/movie';
import { SelectDropdown, type SelectOption } from './SelectDropdown';

interface SearchCommandBarProps {
  inputRef?: RefObject<HTMLInputElement | null>;
  query: string;
  onQueryChange: (value: string) => void;
  mediaType: MediaTypeFilter;
  onMediaTypeChange: (type: MediaTypeFilter) => void;
  sort?: SortOption;
  onSortChange?: (sort: SortOption) => void;
  isSearchActive: boolean;
  isSearching: boolean;
  showSearchInput?: boolean;
  activeGenreLabel?: string;
}

const MEDIA_TABS: Array<{ id: MediaTypeFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'movie', label: 'Movies' },
  { id: 'series', label: 'Series' },
];

const SORT_OPTIONS: ReadonlyArray<SelectOption<SortOption>> = [
  { value: 'featured', label: 'Featured Order' },
  { value: 'newest', label: 'Newest Release' },
  { value: 'title', label: 'Title (A–Z)' },
];

export function SearchCommandBar({
  inputRef,
  query,
  onQueryChange,
  mediaType,
  onMediaTypeChange,
  sort = 'featured',
  onSortChange,
  isSearchActive,
  isSearching,
  showSearchInput = true,
  activeGenreLabel,
}: SearchCommandBarProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {showSearchInput && (
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B8379]"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && query) {
                  onQueryChange('');
                }
              }}
              placeholder="Search movies or series by title, genre, cast, or VJ..."
              aria-label="Search movies and series"
              className="h-12 w-full rounded-xl border border-[#F6F2EC]/12 bg-[#131115] pl-11 pr-11 text-sm text-[#F6F2EC] placeholder:text-[#8B8379] transition-colors focus:border-[#FF6B57] focus:outline-none focus:ring-2 focus:ring-[#FF6B57]/30"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  onQueryChange('');
                  inputRef?.current?.focus();
                }}
                aria-label="Clear search query"
                className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#B3ACA3] hover:bg-[#F6F2EC]/10 hover:text-[#F6F2EC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div
            role="group"
            aria-label="Filter by media type"
            className="flex items-center gap-1 rounded-xl border border-[#F6F2EC]/12 bg-[#131115] p-1"
          >
            {MEDIA_TABS.map((tab) => {
              const active = mediaType === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onMediaTypeChange(tab.id)}
                  className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57] ${
                    active
                      ? 'bg-[#FF6B57] text-[#0B0A0C]'
                      : 'text-[#D6CFC7] hover:text-[#F6F2EC]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {onSortChange && (
            <div className="flex items-center gap-2.5">
              <label htmlFor="library-sort" className="text-xs font-medium text-[#B3ACA3] whitespace-nowrap">
                Sort
              </label>
              <SelectDropdown
                id="library-sort"
                ariaLabel="Sort titles"
                value={sort}
                options={SORT_OPTIONS}
                disabled={isSearchActive}
                onChange={onSortChange}
              />
            </div>
          )}
        </div>
      </div>

      {(isSearchActive || activeGenreLabel) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#B3ACA3]">
          {isSearchActive ? (
            <p>
              {isSearching
                ? `Searching for “${query.trim()}”…`
                : `Search results for “${query.trim()}”`}
            </p>
          ) : (
            activeGenreLabel && <p>Showing {activeGenreLabel}</p>
          )}
        </div>
      )}
    </div>
  );
}
