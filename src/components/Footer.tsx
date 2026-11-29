import { TelegramIcon, WhatsAppIcon } from './BrandIcons';

export type LegalPageKind = 'privacy' | 'dmca' | 'disclaimer';

export const WHATSAPP_CHANNEL_URL = 'https://whatsapp.com/channel/0029VbEHQiVC1FuJxSV3ML31';
export const TELEGRAM_COMMUNITY_URL = 'https://t.me/amdtechapps';

interface FooterProps {
  onOpenLegal: (kind: LegalPageKind) => void;
  onNavigateHome: () => void;
}

export function Footer({ onOpenLegal, onNavigateHome }: FooterProps) {
  return (
    <footer id="about" className="border-t border-[#F6F2EC]/10 bg-[#0B0A0C]">
      <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-6 px-6 py-10 sm:flex-row sm:items-center lg:px-10">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onNavigateHome}
            className="font-display text-lg font-semibold text-[#F6F2EC] hover:text-[#FF6B57] transition-colors cursor-pointer"
          >
            Charma Movies
          </button>
          <p className="text-xs text-[#8B8379]">
            Watch and download translated movies, original cinema, Nollywood, and live sports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs text-[#B3ACA3]">
          <div className="flex items-center gap-2.5">
            <a
              href={WHATSAPP_CHANNEL_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Join WhatsApp Channel"
              title="WhatsApp Channel"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#F6F2EC]/12 bg-[#131115] transition-colors hover:border-[#25D366]/60 hover:bg-[#1A171D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
            >
              <WhatsAppIcon className="h-5 w-5" />
            </a>
            <a
              href={TELEGRAM_COMMUNITY_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Join Telegram Community"
              title="Telegram Community"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#F6F2EC]/12 bg-[#131115] transition-colors hover:border-[#229ED9]/60 hover:bg-[#1A171D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
            >
              <TelegramIcon className="h-5 w-5" />
            </a>
          </div>

          <button
            type="button"
            onClick={() => onOpenLegal('privacy')}
            className="hover:text-[#F6F2EC] transition-colors cursor-pointer"
          >
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => onOpenLegal('dmca')}
            className="hover:text-[#F6F2EC] transition-colors cursor-pointer"
          >
            DMCA
          </button>
          <button
            type="button"
            onClick={() => onOpenLegal('disclaimer')}
            className="hover:text-[#F6F2EC] transition-colors cursor-pointer"
          >
            Disclaimer
          </button>
          <a href="#top" className="hover:text-[#F6F2EC] transition-colors">
            Back to Top
          </a>
          <span className="text-[#8B8379] tabular-nums">© 2026 Charma Movies</span>
        </div>
      </div>
    </footer>
  );
}
