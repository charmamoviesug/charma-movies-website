import { Check, Copy, Share2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Movie } from '../types/movie';
import { TelegramIcon, WhatsAppIcon } from './BrandIcons';
import { MoviePoster } from './MoviePoster';

interface ShareModalProps {
  isOpen: boolean;
  movie: Movie | null;
  onClose: () => void;
}

export function ShareModal({ isOpen, movie, onClose }: ShareModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, movie?.id]);

  if (!isOpen || !movie) return null;

  const shareUrl = `${window.location.origin}/?title=${encodeURIComponent(movie.id)}&type=${encodeURIComponent(
    movie.type
  )}`;
  const shortSynopsis =
    movie.synopsis.length > 120 ? `${movie.synopsis.slice(0, 117)}…` : movie.synopsis;
  const shareText = `${movie.title}${movie.year ? ` (${movie.year})` : ''} — Watch on Charma Movies\n${shortSynopsis}`;

  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedTextWithUrl = encodeURIComponent(`${shareText}\n${shareUrl}`);
  const encodedTextOnly = encodeURIComponent(shareText);

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      // Fallback copy via selection
      const input = document.getElementById('share-link-input') as HTMLInputElement | null;
      if (input) {
        input.select();
        document.execCommand?.('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2400);
      }
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      await navigator.share({
        title: `${movie.title} — Charma Movies`,
        text: shortSynopsis,
        url: shareUrl,
      });
    } catch {
      // User cancelled share sheet
    }
  };

  const bannerPreview = movie.backdropUrl ?? movie.posterUrl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-[#F6F2EC]/15 bg-[#131115] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#F6F2EC]/10 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Share2 className="h-4 w-4 text-[#FF6B57]" aria-hidden="true" />
            <h2 id="share-modal-title" className="font-display text-lg font-semibold text-[#F6F2EC]">
              Share Title
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#F6F2EC]/10 bg-[#1A171D] text-[#B3ACA3] transition-colors hover:border-[#F6F2EC]/30 hover:text-[#F6F2EC] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          {/* Movie Banner + Details Preview */}
          <div className="overflow-hidden rounded-xl border border-[#F6F2EC]/10 bg-[#1A171D]">
            {bannerPreview && (
              <div className="relative aspect-[16/8] w-full overflow-hidden bg-black">
                <img
                  src={bannerPreview}
                  alt={movie.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#1A171D] via-transparent to-transparent"
                />
              </div>
            )}
            <div className="flex items-start gap-3 p-3.5">
              <div className="h-14 w-10 shrink-0 overflow-hidden rounded-md border border-[#F6F2EC]/10 bg-[#131115]">
                <MoviePoster
                  posterUrl={movie.posterUrl}
                  title={movie.title}
                  subtitle={movie.type === 'series' ? 'Series' : 'Movie'}
                  genre={movie.genres[0] ?? 'Feature'}
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-semibold text-[#F6F2EC] truncate">
                  {movie.title}
                </p>
                <p className="mt-0.5 text-[11px] text-[#FF6B57] truncate">
                  {[movie.type === 'series' ? 'Series' : 'Movie', movie.year, movie.genres[0]]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <p className="mt-1 text-[11px] text-[#B3ACA3] line-clamp-2">{movie.synopsis}</p>
              </div>
            </div>
          </div>

          {/* Share to Apps */}
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-[#B3ACA3]">Share via app</p>
            <div className="grid grid-cols-2 gap-2.5">
              <a
                href={`https://wa.me/?text=${encodedTextWithUrl}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] items-center gap-2.5 rounded-xl border border-[#F6F2EC]/12 bg-[#1A171D] px-3.5 py-2 text-xs font-semibold text-[#F6F2EC] transition-colors hover:border-[#25D366]/60 hover:bg-[#221E26]"
              >
                <WhatsAppIcon className="h-5 w-5 shrink-0" />
                <span>WhatsApp</span>
              </a>

              <a
                href={`https://t.me/share/url?url=${encodedUrl}&text=${encodedTextOnly}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] items-center gap-2.5 rounded-xl border border-[#F6F2EC]/12 bg-[#1A171D] px-3.5 py-2 text-xs font-semibold text-[#F6F2EC] transition-colors hover:border-[#229ED9]/60 hover:bg-[#221E26]"
              >
                <TelegramIcon className="h-5 w-5 shrink-0" />
                <span>Telegram</span>
              </a>

              <a
                href={`https://twitter.com/intent/tweet?text=${encodedTextOnly}&url=${encodedUrl}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] items-center gap-2.5 rounded-xl border border-[#F6F2EC]/12 bg-[#1A171D] px-3.5 py-2 text-xs font-semibold text-[#F6F2EC] transition-colors hover:border-[#F6F2EC]/35 hover:bg-[#221E26]"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0B0A0C] text-[11px] font-bold text-[#F6F2EC]">
                  X
                </span>
                <span>Post on X</span>
              </a>

              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] items-center gap-2.5 rounded-xl border border-[#F6F2EC]/12 bg-[#1A171D] px-3.5 py-2 text-xs font-semibold text-[#F6F2EC] transition-colors hover:border-[#1877F2]/60 hover:bg-[#221E26]"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1877F2] text-xs font-bold text-white">
                  f
                </span>
                <span>Facebook</span>
              </a>
            </div>

            {canNativeShare && (
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#F6F2EC]/12 bg-[#1A171D] px-4 py-2 text-xs font-medium text-[#D6CFC7] transition-colors hover:border-[#F6F2EC]/30 hover:text-[#F6F2EC] cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5 text-[#FF6B57]" aria-hidden="true" />
                <span>More Device Apps…</span>
              </button>
            )}
          </div>

          {/* Copy Link */}
          <div className="space-y-2 border-t border-[#F6F2EC]/10 pt-4">
            <label htmlFor="share-link-input" className="block text-xs font-medium text-[#B3ACA3]">
              Share link
            </label>
            <div className="flex items-center gap-2">
              <input
                id="share-link-input"
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="h-10 min-w-0 flex-1 rounded-lg border border-[#F6F2EC]/12 bg-[#0B0A0C] px-3 text-xs text-[#D6CFC7] focus:border-[#FF6B57] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#FF6B57] px-4 text-xs font-semibold text-[#0B0A0C] transition-colors hover:bg-[#FF806E] cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
