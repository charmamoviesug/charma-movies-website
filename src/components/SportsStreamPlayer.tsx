import Hls from 'hls.js';
import { ArrowLeft, Loader2, Radio, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { fetchSportsEvent } from '../services/sportsApi';
import type { SportsClip, SportsMatch } from '../types/sports';

interface SportsStreamPlayerProps {
  match: SportsMatch;
  initialClip?: SportsClip | null;
  onBack: () => void;
}

export function SportsStreamPlayer({
  match: initialMatch,
  initialClip = null,
  onBack,
}: SportsStreamPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const activeUrlRef = useRef<string | null>(null);

  const [match, setMatch] = useState<SportsMatch>(initialMatch);
  const [activeClip, setActiveClip] = useState<SportsClip | null>(initialClip);
  const [streamUrl, setStreamUrl] = useState<string | null>(
    initialClip ? initialClip.url : initialMatch.liveStream.url
  );
  const [isLoading, setIsLoading] = useState<boolean>(!initialClip);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState<number>(0);

  const isLiveMode = !activeClip && match.status === 'live';

  useEffect(() => {
    setMatch(initialMatch);
    setActiveClip(initialClip);
    setStreamUrl(initialClip ? initialClip.url : initialMatch.liveStream.url);
    setErrorMsg(null);
  }, [initialMatch, initialClip]);

  // Live match stream fetch + 30s token refresh loop
  useEffect(() => {
    if (activeClip) {
      setIsLoading(false);
      setStreamUrl(activeClip.url);
      return;
    }

    let cancelled = false;
    const loadFreshEvent = async (initial = false) => {
      if (initial) {
        setIsLoading(true);
        setErrorMsg(null);
      }
      try {
        const fresh = await fetchSportsEvent(initialMatch.id, true);
        if (cancelled) return;
        setMatch(fresh);

        if (fresh.status === 'live') {
          if (fresh.liveStream?.url) {
            setStreamUrl(fresh.liveStream.url);
            setErrorMsg(null);
          } else {
            setErrorMsg('Live feed is temporarily unavailable for this match.');
          }
        } else if (fresh.replay[0]?.url) {
          setActiveClip(fresh.replay[0]);
          setStreamUrl(fresh.replay[0].url);
        } else if (fresh.highlights[0]?.url) {
          setActiveClip(fresh.highlights[0]);
          setStreamUrl(fresh.highlights[0].url);
        } else {
          setErrorMsg('This match is not live yet and has no replay clips available.');
        }
      } catch (err) {
        if (!cancelled && initial) {
          setErrorMsg((err as Error).message || 'Unable to load match stream.');
        }
      } finally {
        if (!cancelled && initial) setIsLoading(false);
      }
    };

    void loadFreshEvent(true);

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadFreshEvent(false);
      }
    }, 30_000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [initialMatch.id, activeClip, retryToken]);

  // Attach HLS or direct MP4 source to <video>
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !streamUrl) return;

    if (activeUrlRef.current === streamUrl && (hlsRef.current || videoEl.src)) {
      return;
    }
    activeUrlRef.current = streamUrl;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const isHlsStream =
      (!activeClip && match.liveStream?.format === 'hls') ||
      streamUrl.toLowerCase().includes('.m3u8');

    setIsBuffering(true);
    setErrorMsg(null);

    if (isHlsStream && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 30,
      });
      hlsRef.current = hls;
      hls.loadSource(streamUrl);
      hls.attachMedia(videoEl);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setIsBuffering(false);
        videoEl.play().catch(() => {});
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
          return;
        }
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          hls.startLoad();
          return;
        }
        setIsBuffering(false);
        setErrorMsg('Live stream interrupted. Click Retry to reconnect.');
      });

      return () => {
        hls.destroy();
        if (hlsRef.current === hls) hlsRef.current = null;
      };
    }

    videoEl.src = streamUrl;
    videoEl.play().catch(() => {});

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [streamUrl, activeClip, match.liveStream?.format]);

  const allClips = [
    ...match.replay.map((c) => ({ ...c, kind: 'Replay' as const })),
    ...match.highlights.map((c) => ({ ...c, kind: 'Highlight' as const })),
  ];

  const kickoffLabel = match.startTime
    ? new Date(match.startTime).toLocaleString([], {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  return (
    <div className="mx-auto min-h-[80vh] max-w-[1440px] px-6 py-8 lg:px-10 lg:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#F6F2EC]/12 bg-[#131115] px-4 py-2 text-xs font-medium text-[#D6CFC7] transition-colors hover:border-[#F6F2EC]/30 hover:text-[#F6F2EC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Sports</span>
        </button>

        <p className="text-xs text-[#B3ACA3]">
          {match.league}
          {match.round ? ` · ${match.round}` : ''}
          {kickoffLabel ? ` · ${kickoffLabel}` : ''}
        </p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#F6F2EC]/12 bg-[#131115]">
        {/* Match Scoreboard Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F6F2EC]/10 bg-[#18151B] px-6 py-4">
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-sm font-semibold text-[#F6F2EC]">
              {match.teams.home.name}
            </span>
            <span className="rounded-lg border border-[#F6F2EC]/12 bg-[#0B0A0C] px-3 py-1 font-mono text-base font-bold text-[#FF6B57] tabular-nums">
              {match.teams.home.score ?? '-'} : {match.teams.away.score ?? '-'}
            </span>
            <span className="text-sm font-semibold text-[#F6F2EC]">
              {match.teams.away.name}
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-xs">
            {isLiveMode ? (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-rose-600/20 px-2.5 py-1 font-semibold text-rose-400">
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                <span>LIVE{match.timeDesc ? ` · ${match.timeDesc}` : ''}</span>
              </span>
            ) : activeClip ? (
              <span className="font-medium text-[#FF6B57]">{activeClip.title}</span>
            ) : (
              <span className="capitalize text-[#B3ACA3]">{match.status}</span>
            )}
          </div>
        </div>

        {/* Video Stage */}
        <div className="relative bg-black">
          {isLoading ? (
            <div className="flex aspect-video max-h-[540px] w-full flex-col items-center justify-center gap-3">
              <Loader2 className="h-7 w-7 animate-spin text-[#FF6B57]" aria-hidden="true" />
              <p className="text-xs text-[#D6CFC7]">Connecting to live broadcast…</p>
            </div>
          ) : errorMsg ? (
            <div className="flex aspect-video max-h-[540px] w-full flex-col items-center justify-center gap-4 px-6 text-center">
              <p className="font-display text-lg font-semibold text-[#F6F2EC]">
                Stream Unavailable
              </p>
              <p className="max-w-md text-xs text-[#B3ACA3]">{errorMsg}</p>
              <button
                type="button"
                onClick={() => {
                  activeUrlRef.current = null;
                  setRetryToken((t) => t + 1);
                }}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#FF6B57] px-5 py-2.5 text-sm font-semibold text-[#0B0A0C] hover:bg-[#FF806E] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Retry Stream</span>
              </button>
            </div>
          ) : (
            <div className="relative">
              <video
                ref={videoRef}
                controls
                autoPlay
                playsInline
                poster={activeClip?.cover ?? undefined}
                onWaiting={() => setIsBuffering(true)}
                onCanPlay={() => setIsBuffering(false)}
                onPlaying={() => setIsBuffering(false)}
                onError={() => {
                  setIsBuffering(false);
                  setErrorMsg('Playback failed. Try retrying or choosing another clip.');
                }}
                className="aspect-video max-h-[540px] w-full bg-black"
              />

              {isBuffering && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/50">
                  <div className="flex items-center gap-2 rounded-lg border border-[#F6F2EC]/15 bg-[#131115]/95 px-4 py-2 text-xs text-[#F6F2EC]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#FF6B57]" aria-hidden="true" />
                    <span>Buffering match feed…</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Replays & Highlights Switcher if clips exist */}
        {allClips.length > 0 && (
          <div className="border-t border-[#F6F2EC]/10 p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-[#F6F2EC]">
                Match Replays &amp; Highlights
              </h2>
              {match.status === 'live' && activeClip && (
                <button
                  type="button"
                  onClick={() => {
                    activeUrlRef.current = null;
                    setActiveClip(null);
                    setRetryToken((t) => t + 1);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#FF6B57] px-3.5 py-1.5 text-xs font-semibold text-[#0B0A0C] hover:bg-[#FF806E] cursor-pointer"
                >
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Return to Live Stream</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {allClips.map((clip) => {
                const isSelected = activeClip?.id === clip.id && activeClip?.url === clip.url;
                return (
                  <button
                    key={`${clip.kind}-${clip.id}`}
                    type="button"
                    onClick={() => {
                      activeUrlRef.current = null;
                      setActiveClip(clip);
                      setStreamUrl(clip.url);
                      setErrorMsg(null);
                    }}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#FF6B57] bg-[#FF6B57]/12'
                        : 'border-[#F6F2EC]/10 bg-[#1A171D] hover:border-[#F6F2EC]/25'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[#FF6B57]">{clip.kind}</p>
                      <p className="mt-0.5 text-xs font-semibold text-[#F6F2EC] truncate">
                        {clip.title}
                      </p>
                    </div>
                    {clip.durationSeconds ? (
                      <span className="shrink-0 font-mono text-xs text-[#B3ACA3] tabular-nums">
                        {Math.floor(clip.durationSeconds / 60)}:
                        {String(clip.durationSeconds % 60).padStart(2, '0')}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
