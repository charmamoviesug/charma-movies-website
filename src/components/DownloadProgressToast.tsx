import { CheckCircle2, Download, ExternalLink, Pause, Play, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  cancelDownload,
  dismissDownload,
  pauseDownload,
  resumeDownload,
  subscribeDownloads,
  type DownloadItem,
} from '../services/downloadManager';

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DownloadProgressToast() {
  const [items, setItems] = useState<DownloadItem[]>([]);

  useEffect(() => {
    return subscribeDownloads(setItems);
  }, []);

  const visibleItems = items.filter((item) => item.showInToast);
  if (visibleItems.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
    >
      {visibleItems.map((item) => {
        const percent =
          item.totalBytes && item.totalBytes > 0
            ? Math.min(100, Math.round((item.loadedBytes / item.totalBytes) * 100))
            : null;
        const isActive =
          item.status === 'starting' || item.status === 'downloading' || item.status === 'saving';
        const isPaused = item.status === 'paused';
        const showProgressBar = isActive || isPaused;

        return (
          <div
            key={item.id}
            className="rounded-xl border border-[#F6F2EC]/15 bg-[#131115]/95 p-3.5 shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                {item.status === 'completed' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4 shrink-0 text-[#FF6B57]" aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#F6F2EC]">{item.filename}</p>
                  <p className="mt-0.5 text-[11px] text-[#B3ACA3] tabular-nums">
                    {item.status === 'starting' && 'Connecting to media stream…'}
                    {item.status === 'downloading' &&
                      (item.totalBytes
                        ? `${formatBytes(item.loadedBytes)} / ${formatBytes(item.totalBytes)} (${percent}%)`
                        : `${formatBytes(item.loadedBytes)} downloaded`)}
                    {item.status === 'paused' &&
                      (item.totalBytes
                        ? `${formatBytes(item.loadedBytes)} / ${formatBytes(item.totalBytes)} (${percent}%) · Paused`
                        : `${formatBytes(item.loadedBytes)} · Paused`)}
                    {item.status === 'saving' && 'Preparing file save…'}
                    {item.status === 'completed' && 'Download saved'}
                    {item.status === 'cancelled' && 'Download cancelled'}
                    {item.status === 'error' && (item.error || 'Download failed')}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {item.supportsPauseResume && (item.status === 'downloading' || item.status === 'starting') && (
                  <button
                    type="button"
                    onClick={() => pauseDownload(item.id)}
                    aria-label={`Pause ${item.filename}`}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-[#F6F2EC]/15 bg-[#1A171D] px-2 text-[11px] font-medium text-[#F6F2EC] transition-colors hover:border-[#F6F2EC]/35 hover:bg-[#242029] cursor-pointer"
                  >
                    <Pause className="h-3 w-3" aria-hidden="true" />
                    <span>Pause</span>
                  </button>
                )}

                {item.supportsPauseResume && isPaused && (
                  <button
                    type="button"
                    onClick={() => resumeDownload(item.id)}
                    aria-label={`Resume ${item.filename}`}
                    className="inline-flex h-7 items-center gap-1 rounded-md bg-[#FF6B57] px-2.5 text-[11px] font-semibold text-[#0B0A0C] transition-colors hover:bg-[#FF806E] cursor-pointer"
                  >
                    <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                    <span>Resume</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    isActive || isPaused ? cancelDownload(item.id) : dismissDownload(item.id)
                  }
                  aria-label={
                    isActive || isPaused ? `Cancel ${item.filename}` : `Dismiss ${item.filename}`
                  }
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#B3ACA3] hover:bg-[#F6F2EC]/10 hover:text-[#F6F2EC] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {showProgressBar && (
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#1A171D]">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    isPaused ? 'bg-amber-400' : 'bg-[#FF6B57]'
                  } ${percent === null && isActive ? 'w-1/3 animate-pulse' : ''}`}
                  style={percent !== null ? { width: `${percent}%` } : undefined}
                />
              </div>
            )}

            {item.status === 'error' && (
              <div className="mt-2 flex items-center justify-between gap-2">
                {item.supportsPauseResume && item.loadedBytes > 0 ? (
                  <button
                    type="button"
                    onClick={() => resumeDownload(item.id)}
                    className="inline-flex items-center gap-1 rounded-md bg-[#FF6B57] px-2.5 py-1 text-[11px] font-semibold text-[#0B0A0C] hover:bg-[#FF806E] cursor-pointer"
                  >
                    <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                    <span>Resume</span>
                  </button>
                ) : (
                  <span />
                )}
                <a
                  href={item.rawUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FF6B57] hover:text-[#FF806E]"
                >
                  <span>Open direct media file</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
