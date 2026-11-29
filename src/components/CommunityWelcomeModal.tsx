import { MessageSquareHeart, Sparkles, X } from 'lucide-react';
import { useEffect } from 'react';
import { TelegramIcon, WhatsAppIcon } from './BrandIcons';
import { TELEGRAM_COMMUNITY_URL, WHATSAPP_CHANNEL_URL } from './Footer';

interface CommunityWelcomeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CommunityWelcomeModal({ isOpen, onClose }: CommunityWelcomeModalProps) {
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
      aria-labelledby="community-welcome-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-[#F6F2EC]/15 bg-[#131115] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#F6F2EC]/10 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#FF6B57]/30 bg-[#FF6B57]/15 text-[#FF6B57]">
              <MessageSquareHeart className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="community-welcome-title"
                className="font-display text-xl font-semibold text-[#F6F2EC]"
              >
                Join the Charma Movies Community
              </h2>
              <p className="mt-0.5 text-xs text-[#B3ACA3]">
                Stay connected with updates, requests, and direct support
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close welcome dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#F6F2EC]/10 bg-[#1A171D] text-[#B3ACA3] transition-colors hover:border-[#F6F2EC]/30 hover:text-[#F6F2EC] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <p className="text-sm leading-relaxed text-[#D6CFC7]">
            Want to <span className="font-semibold text-[#F6F2EC]">request a movie</span>,{' '}
            <span className="font-semibold text-[#F6F2EC]">share feedback or a complaint</span>,{' '}
            <span className="font-semibold text-[#F6F2EC]">report an issue</span>,{' '}
            <span className="font-semibold text-[#F6F2EC]">get a project built by us</span>, or{' '}
            <span className="font-semibold text-[#F6F2EC]">chat with friends</span>? Join our
            official WhatsApp Channel and Telegram Community below.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <a
              href={WHATSAPP_CHANNEL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 rounded-xl border border-[#25D366]/35 bg-[#1A171D] px-4 py-3.5 transition-colors hover:border-[#25D366]/70 hover:bg-[#211E26]"
            >
              <WhatsAppIcon className="h-7 w-7 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#F6F2EC]">WhatsApp Channel</p>
                <p className="text-[11px] text-[#B3ACA3]">New uploads &amp; alerts</p>
              </div>
            </a>

            <a
              href={TELEGRAM_COMMUNITY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 rounded-xl border border-[#229ED9]/35 bg-[#1A171D] px-4 py-3.5 transition-colors hover:border-[#229ED9]/70 hover:bg-[#211E26]"
            >
              <TelegramIcon className="h-7 w-7 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#F6F2EC]">Telegram Community</p>
                <p className="text-[11px] text-[#B3ACA3]">Requests, projects &amp; chat</p>
              </div>
            </a>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F6F2EC]/10 pt-4">
            <span className="inline-flex items-center gap-1.5 text-xs text-[#8B8379]">
              <Sparkles className="h-3.5 w-3.5 text-[#FF6B57]" aria-hidden="true" />
              <span>We reply fastest on Telegram</span>
            </span>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[42px] items-center rounded-lg bg-[#FF6B57] px-5 py-2 text-sm font-semibold text-[#0B0A0C] transition-colors hover:bg-[#FF806E] cursor-pointer"
            >
              Continue Watching
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
