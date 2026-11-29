import { Film } from 'lucide-react';
import { useEffect, useState } from 'react';

interface MoviePosterProps {
  posterUrl: string | null;
  title: string;
  subtitle: string;
  genre: string;
  className?: string;
}

export function MoviePoster({
  posterUrl,
  title,
  subtitle,
  genre,
  className = '',
}: MoviePosterProps) {
  const [hasError, setHasError] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    setHasError(false);
    setIsLoaded(false);
  }, [posterUrl]);

  const showFallback = !posterUrl || hasError;

  if (showFallback) {
    return (
      <div
        className={`flex h-full w-full flex-col justify-between bg-gradient-to-br from-[#1B171D] via-[#131115] to-[#2B1715] p-4 text-left ${className}`}
      >
        <div className="flex items-center justify-between text-[#8B8379]">
          <Film className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-[#FF6B57] truncate">{genre}</p>
          <p className="font-display text-base font-semibold leading-snug text-[#F6F2EC] line-clamp-3">
            {title}
          </p>
          <p className="text-xs text-[#B3ACA3] truncate">{subtitle}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative h-full w-full bg-[#131115] ${className}`}>
      {!isLoaded && <div className="absolute inset-0 animate-pulse bg-[#1A171D]" />}
      <img
        src={posterUrl}
        alt={`${title} poster`}
        loading="lazy"
        referrerPolicy="no-referrer"
        onLoad={() => setIsLoaded(true)}
        onError={() => setHasError(true)}
        className={`h-full w-full object-cover transition-opacity duration-200 ${
          isLoaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
