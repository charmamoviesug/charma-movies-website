import { Download, Film, Loader2, X } from 'lucide-react';
import { useEffect } from 'react';
import type { StreamQualityOption } from '../types/movie';

export interface ResolutionDownloadModalProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  qualities: StreamQualityOption[];
  isLoading: boolean;
  error?: string | null;
  onSelectQuality: (quality: StreamQualityOption) => void;
  onClose: () => void;
}

function formatSizeMb(sizeMb?: number): string {
  if (typeof sizeMb !== 'number' || !Number.isFinite(sizeMb) || sizeMb <= 0) {
    return 'Size unavailable';
  }
  if (sizeMb >= 1024) {
    return `${(sizeMb / 1024).toFixed(2)} GB`;
  }
  return `${sizeMb >= 100 ? Math.round(sizeMb) : sizeMb.toFixed(1)} MB`;
}

function getQualityBadge(resolution: number): string {
  if (resolution >= 2160) return '4K UHD';
  if (resolution >= 1080) return 'Full HD';
  if (resolution >= 720) return 'HD';
  return 'SD';
}

export function ResolutionDownloadModal({
  isOpen,
  title,
  subtitle,
  qualities,
  isLoading,
  error,
  onSelectQuality,
  onClose,
}: ResolutionDownloadModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="resolution-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-[#F6F2EC]/15 bg-[#131115] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#F6F2EC]/10 px-6 py-4">
          <div className="min-w-0">
            <h2
              id="resolution-modal-title"
              className="font-display text-lg font-semibold text-[#F6F2EC]"
            >
              Select Download Resolution
            </h2>
            <p className="mt-0.5 truncate text-xs text-[#B3ACA3]">
              {title}
              {subtitle ? ` · ${subtitle}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close resolution selector"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#F6F2EC]/10 bg-[#1A171D] text-[#B3ACA3] transition-colors hover:border-[#F6F2EC]/25 hover:text-[#F6F2EC] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#FF6B57]" aria-hidden="true" />
              <p className="text-xs text-[#B3ACA3]">
                Loading available resolutions and file sizes…
              </p>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-[#FF6B57]/30 bg-[#FF6B57]/10 p-4 text-center">
              <p className="text-xs font-medium text-[#F6F2EC]">{error}</p>
            </div>
          ) : qualities.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
              <Film className="h-6 w-6 text-[#8B8379]" aria-hidden="true" />
              <p className="text-xs text-[#B3ACA3]">
                No downloadable resolutions found for this title right now.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {qualities.map((q) => (
                <button
                  key={`${q.resolution}-${q.downloadUrl ?? q.url}`}
                  type="button"
                  onClick={() => onSelectQuality(q)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#F6F2EC]/12 bg-[#1A171D] px-4 py-3 text-left transition-colors hover:border-[#FF6B57] hover:bg-[#221E26] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#F6F2EC] tabular-nums">
                        {q.resolution}p
                      </span>
                      <span className="rounded bg-[#0B0A0C] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#FF6B57]">
                        {getQualityBadge(q.resolution)}
                      </span>
                      {q.codec && (
                        <span className="text-[10px] uppercase text-[#8B8379]">{q.codec}</span>
                      )}
                    </div>
                    <p className="mt-1 font-mono text-xs text-[#B3ACA3] tabular-nums">
                      File size: {formatSizeMb(q.sizeMb)}
                    </p>
                  </div>

                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#FF6B57] px-3 py-1.5 text-xs font-semibold text-[#0B0A0C]">
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
