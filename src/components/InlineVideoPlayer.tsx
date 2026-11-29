import { Download, Loader2, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { buildCaptionVttUrl, buildStreamProxyUrl } from '../services/movieApi';
import type { SubtitleTrack } from '../types/movie';

interface InlineVideoPlayerProps {
  src: string;
  title: string;
  poster?: string;
  episodeLabel?: string;
  episodeDuration?: string;
  captions?: SubtitleTrack[];
  initialTimeSeconds?: number;
  onProgress?: (currentTime: number, duration: number) => void;
  onDownload: () => void;
  onEnded?: () => void;
}

type PlaybackStage = 'direct' | 'mse-remux' | 'proxy' | 'error';

function detectAvc1CodecFromBuffer(chunk: Uint8Array): string {
  for (let i = 0; i <= chunk.byteLength - 8; i++) {
    if (
      chunk[i] === 0x61 &&
      chunk[i + 1] === 0x76 &&
      chunk[i + 2] === 0x63 &&
      chunk[i + 3] === 0x43
    ) {
      const profile = chunk[i + 5].toString(16).padStart(2, '0');
      const compat = chunk[i + 6].toString(16).padStart(2, '0');
      const level = chunk[i + 7].toString(16).padStart(2, '0');
      return `video/mp4; codecs="avc1.${profile}${compat}${level}, mp4a.40.2"`;
    }
  }
  return 'video/mp4; codecs="avc1.4d4028, mp4a.40.2"';
}

function getInitialStage(src: string): PlaybackStage {
  const lower = src.toLowerCase();
  if (lower.endsWith('.mkv') || lower.includes('.mkv?')) {
    return 'mse-remux';
  }
  return 'direct';
}

export function InlineVideoPlayer({
  src,
  title,
  poster,
  episodeLabel,
  episodeDuration,
  captions,
  initialTimeSeconds = 0,
  onProgress,
  onDownload,
  onEnded,
}: InlineVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const appliedResumeForSrcRef = useRef<string | null>(null);
  const lastProgressEmitRef = useRef<number>(0);
  const latestProgressRef = useRef<{ time: number; duration: number }>({ time: 0, duration: 0 });
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;

  const [stage, setStage] = useState<PlaybackStage>(() => getInitialStage(src));
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [retryCount, setRetryCount] = useState<number>(0);

  useEffect(() => {
    setStage(getInitialStage(src));
    setIsBuffering(getInitialStage(src) === 'mse-remux');
    appliedResumeForSrcRef.current = null;
  }, [src, retryCount]);

  useEffect(() => {
    return () => {
      const { time, duration } = latestProgressRef.current;
      if (time >= 1 && onProgressRef.current) {
        onProgressRef.current(time, duration);
      }
    };
  }, [src]);

  useEffect(() => {
    if (stage !== 'mse-remux') return;
    const videoEl = videoRef.current;
    if (!videoEl) return;

    if (typeof MediaSource === 'undefined') {
      setStage('proxy');
      return;
    }

    let cancelled = false;
    const abortController = new AbortController();
    const mediaSource = new MediaSource();
    const objectUrl = URL.createObjectURL(mediaSource);

    setIsBuffering(true);
    videoEl.src = objectUrl;

    const cleanup = () => {
      cancelled = true;
      abortController.abort();
      if (videoEl.src === objectUrl) {
        videoEl.removeAttribute('src');
        videoEl.load();
      }
      URL.revokeObjectURL(objectUrl);
    };

    mediaSource.addEventListener(
      'sourceopen',
      async () => {
        if (cancelled) return;
        try {
          const remuxUrl = buildStreamProxyUrl(src, true);
          const response = await fetch(remuxUrl, { signal: abortController.signal });
          if (!response.ok || !response.body) {
            throw new Error(`Stream unavailable (${response.status})`);
          }
          const contentType = (response.headers.get('content-type') || '').toLowerCase();
          if (contentType.includes('text/html') || contentType.includes('application/json')) {
            throw new Error('Unexpected non-video response.');
          }

          const reader = response.body.getReader();
          const firstRead = await reader.read();
          if (cancelled || firstRead.done || !firstRead.value) {
            throw new Error('Empty stream.');
          }

          const firstChunk = firstRead.value;
          let mimeCodec = detectAvc1CodecFromBuffer(firstChunk);
          if (!MediaSource.isTypeSupported(mimeCodec)) {
            const fallbacks = [
              'video/mp4; codecs="avc1.4d4028, mp4a.40.2"',
              'video/mp4; codecs="avc1.640028, mp4a.40.2"',
              'video/mp4; codecs="avc1.42E01E, mp4a.40.2"',
              'video/mp4',
            ];
            mimeCodec = fallbacks.find((c) => MediaSource.isTypeSupported(c)) ?? '';
          }

          if (!mimeCodec || mediaSource.readyState !== 'open') {
            throw new Error('MediaSource codec unsupported.');
          }

          const sourceBuffer = mediaSource.addSourceBuffer(mimeCodec);

          const waitForUpdateEnd = () =>
            new Promise<void>((resolve, reject) => {
              if (!sourceBuffer.updating) {
                resolve();
                return;
              }
              const onEnd = () => {
                sourceBuffer.removeEventListener('updateend', onEnd);
                sourceBuffer.removeEventListener('error', onErr);
                resolve();
              };
              const onErr = () => {
                sourceBuffer.removeEventListener('updateend', onEnd);
                sourceBuffer.removeEventListener('error', onErr);
                reject(new Error('SourceBuffer error'));
              };
              sourceBuffer.addEventListener('updateend', onEnd);
              sourceBuffer.addEventListener('error', onErr);
            });

          const appendSafe = async (chunk: Uint8Array) => {
            if (cancelled || mediaSource.readyState !== 'open') return;
            await waitForUpdateEnd();
            if (cancelled || mediaSource.readyState !== 'open') return;

            const safeView = new Uint8Array(chunk);
            try {
              sourceBuffer.appendBuffer(safeView);
              await waitForUpdateEnd();
            } catch (err) {
              if ((err as DOMException)?.name === 'QuotaExceededError') {
                const current = videoEl.currentTime;
                if (current > 40) {
                  sourceBuffer.remove(0, current - 30);
                  await waitForUpdateEnd();
                  sourceBuffer.appendBuffer(safeView);
                  await waitForUpdateEnd();
                } else {
                  throw err;
                }
              } else {
                throw err;
              }
            }
          };

          await appendSafe(firstChunk);
          if (!cancelled) {
            setIsBuffering(false);
            videoEl.play().catch(() => {});
          }

          while (!cancelled) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value && value.byteLength > 0) {
              await appendSafe(value);
            }
          }

          if (!cancelled && mediaSource.readyState === 'open') {
            await waitForUpdateEnd();
            if (!cancelled && mediaSource.readyState === 'open') {
              mediaSource.endOfStream();
            }
          }
        } catch (err) {
          if (cancelled || (err as Error).name === 'AbortError') return;
          setIsBuffering(false);
          setStage((prev) => (prev === 'mse-remux' ? 'proxy' : prev));
        }
      },
      { once: true }
    );

    return cleanup;
  }, [src, stage]);

  const handleNativeVideoError = () => {
    if (stage === 'direct') {
      setStage('mse-remux');
    } else if (stage === 'proxy') {
      setStage('error');
    } else if (stage === 'mse-remux') {
      setStage('proxy');
    }
  };

  const nativeSrc =
    stage === 'direct' ? src : stage === 'proxy' ? buildStreamProxyUrl(src, true) : undefined;

  return (
    <div className="border-b border-[#F6F2EC]/10 bg-black">
      {stage === 'error' ? (
        <div className="flex flex-col items-center justify-center gap-4 px-6 py-14 text-center">
          <p className="font-display text-lg font-semibold text-[#F6F2EC]">
            Unable to play this video stream inline
          </p>
          <p className="max-w-md text-xs text-[#B3ACA3]">
            The stream could not be decoded by your browser right now. You can retry loading the
            stream or download the video file directly.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setRetryCount((c) => c + 1)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#F6F2EC]/15 bg-[#1A171D] px-5 py-2.5 text-sm font-medium text-[#F6F2EC] transition-colors hover:border-[#F6F2EC]/30 hover:bg-[#242029] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Retry Stream</span>
            </button>

            <button
              type="button"
              onClick={onDownload}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#FF6B57] px-5 py-2.5 text-sm font-semibold text-[#0B0A0C] transition-colors hover:bg-[#FF806E] cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download Video</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="relative">
          <video
            key={`${src}-${stage}-${retryCount}`}
            ref={videoRef}
            src={nativeSrc}
            controls
            autoPlay
            playsInline
            preload="metadata"
            crossOrigin={captions && captions.length > 0 ? 'anonymous' : undefined}
            poster={poster}
            onWaiting={() => setIsBuffering(true)}
            onLoadedMetadata={() => {
              const videoEl = videoRef.current;
              if (!videoEl) return;
              if (
                initialTimeSeconds > 5 &&
                appliedResumeForSrcRef.current !== src
              ) {
                appliedResumeForSrcRef.current = src;
                const dur = Number.isFinite(videoEl.duration) ? videoEl.duration : 0;
                const targetTime =
                  dur > 15 ? Math.min(initialTimeSeconds, dur - 5) : initialTimeSeconds;
                if (targetTime > 1) {
                  try {
                    videoEl.currentTime = targetTime;
                  } catch {
                    // Ignore seek errors on unbuffered MSE before first append
                  }
                }
              }
            }}
            onCanPlay={() => {
              setIsBuffering(false);
              const videoEl = videoRef.current;
              if (
                videoEl &&
                initialTimeSeconds > 5 &&
                appliedResumeForSrcRef.current !== src
              ) {
                appliedResumeForSrcRef.current = src;
                const dur = Number.isFinite(videoEl.duration) ? videoEl.duration : 0;
                const targetTime =
                  dur > 15 ? Math.min(initialTimeSeconds, dur - 5) : initialTimeSeconds;
                if (targetTime > 1) {
                  try {
                    videoEl.currentTime = targetTime;
                  } catch {
                    // Ignore seek errors
                  }
                }
              }
            }}
            onPlaying={() => setIsBuffering(false)}
            onTimeUpdate={() => {
              const videoEl = videoRef.current;
              if (!videoEl) return;
              const t = videoEl.currentTime;
              const d = Number.isFinite(videoEl.duration) ? videoEl.duration : 0;
              latestProgressRef.current = { time: t, duration: d };
              const now = Date.now();
              if (now - lastProgressEmitRef.current > 2500 && onProgressRef.current) {
                lastProgressEmitRef.current = now;
                onProgressRef.current(t, d);
              }
            }}
            onPause={() => {
              const videoEl = videoRef.current;
              if (!videoEl || !onProgressRef.current) return;
              const t = videoEl.currentTime;
              const d = Number.isFinite(videoEl.duration) ? videoEl.duration : 0;
              latestProgressRef.current = { time: t, duration: d };
              onProgressRef.current(t, d);
            }}
            onError={stage === 'mse-remux' ? undefined : handleNativeVideoError}
            onEnded={onEnded}
            aria-label={`Video player for ${title}`}
            className="aspect-video w-full max-h-[460px] bg-black"
          >
            {captions?.map((cap) => {
              const isEnglish =
                cap.lan.toLowerCase() === 'en' ||
                cap.lanName.toLowerCase() === 'english';
              return (
                <track
                  key={cap.id}
                  kind="subtitles"
                  label={cap.lanName}
                  srcLang={cap.lan}
                  src={buildCaptionVttUrl(cap.url)}
                  default={isEnglish}
                />
              );
            })}
          </video>

          {isBuffering && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/55">
              <div className="flex items-center gap-2.5 rounded-lg border border-[#F6F2EC]/15 bg-[#131115]/95 px-4 py-2 text-xs font-medium text-[#F6F2EC]">
                <Loader2 className="h-4 w-4 animate-spin text-[#FF6B57]" aria-hidden="true" />
                <span>
                  {stage === 'mse-remux' ? 'Preparing compatible stream…' : 'Buffering video…'}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {episodeLabel && (
        <div className="flex items-center justify-between border-t border-[#F6F2EC]/10 bg-[#0B0A0C] px-6 py-2.5 text-xs text-[#D6CFC7]">
          <span className="font-medium text-[#F6F2EC] truncate">{episodeLabel}</span>
          {episodeDuration && (
            <span className="shrink-0 font-mono text-[#B3ACA3] tabular-nums">{episodeDuration}</span>
          )}
        </div>
      )}
    </div>
  );
}
