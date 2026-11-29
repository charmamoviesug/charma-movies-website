import { ArrowLeft } from 'lucide-react';
import { useEffect } from 'react';
import type { LegalPageKind } from './Footer';

interface LegalPageProps {
  kind: LegalPageKind;
  onBack: () => void;
  onSwitchLegal: (kind: LegalPageKind) => void;
}

const LEGAL_CONTENT: Record<
  LegalPageKind,
  {
    title: string;
    updated: string;
    sections: Array<{ heading: string; body: string[] }>;
  }
> = {
  privacy: {
    title: 'Privacy Policy',
    updated: 'Last updated: November 28, 2026',
    sections: [
      {
        heading: '1. Information We Store Locally',
        body: [
          'Charma Movies stores your Favorites list directly in your browser local storage so you can keep track of movies and series across sessions without creating an account.',
          'We do not require account registration, passwords, or payment details to browse, watch, or save titles to your list.',
        ],
      },
      {
        heading: '2. Issue Reports & Support',
        body: [
          'When you submit a playback or listing report through the Report Issue page, we receive the title identifier, selected issue category, and any optional notes you choose to enter. Do not include sensitive personal information in report notes.',
        ],
      },
      {
        heading: '3. External Media & Browser Caching',
        body: [
          'Video streams, trailers, posters, and downloads are fetched from third-party media delivery networks. Those services may receive standard HTTP request information such as your IP address and browser user agent when delivering media files.',
        ],
      },
      {
        heading: '4. Contact',
        body: [
          'For privacy questions or data removal requests, contact Charma Movies at charmamoviesug@gmail.com.',
        ],
      },
    ],
  },
  dmca: {
    title: 'DMCA Copyright Policy',
    updated: 'Last updated: November 28, 2026',
    sections: [
      {
        heading: '1. Respect for Intellectual Property',
        body: [
          'Charma Movies respects the intellectual property rights of creators, studios, and distributors. Charma Movies does not permanently host video files on its application servers and indexes publicly reachable media links and trailers.',
        ],
      },
      {
        heading: '2. Submitting a DMCA Takedown Notice',
        body: [
          'If you are a copyright owner or authorized agent and believe that any listing or link accessible on Charma Movies infringes your copyright, please send a written takedown notice to charmamoviesug@gmail.com with the following details:',
          '• Identification of the copyrighted work claimed to have been infringed.',
          '• Identification of the exact title and URL on Charma Movies where the material appears.',
          '• Your full legal name, organization (if applicable), mailing address, phone number, and email address.',
          '• A statement that you have a good-faith belief that the disputed use is not authorized by the copyright owner, its agent, or the law.',
          '• A statement under penalty of perjury that the information in your notice is accurate and that you are the copyright owner or authorized to act on the owner’s behalf.',
        ],
      },
      {
        heading: '3. Response & Removal',
        body: [
          'Upon receiving a complete and valid DMCA notice, Charma Movies will promptly review the claim and remove or disable access to the identified listing.',
        ],
      },
    ],
  },
  disclaimer: {
    title: 'Disclaimer',
    updated: 'Last updated: November 28, 2026',
    sections: [
      {
        heading: '1. General Information',
        body: [
          'All titles, descriptions, release years, cast credits, and media links displayed on Charma Movies are provided for general entertainment and informational discovery purposes only.',
        ],
      },
      {
        heading: '2. Third-Party Media Availability',
        body: [
          'Charma Movies does not guarantee uninterrupted availability, video resolution, audio track accuracy, or playback compatibility across all devices for external media streams and trailers.',
          'Any downloads or streams initiated by users are accessed directly from third-party media servers and are used at the viewer’s own discretion.',
        ],
      },
      {
        heading: '3. No Warranties & Limitation of Liability',
        body: [
          'Charma Movies is provided on an "as is" and "as available" basis without warranties of any kind. Charma Movies is not liable for any damages, connection interruptions, or third-party content issues arising from use of this website.',
        ],
      },
    ],
  },
};

export function LegalPage({ kind, onBack, onSwitchLegal }: LegalPageProps) {
  const doc = LEGAL_CONTENT[kind];

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [kind]);

  return (
    <div className="mx-auto min-h-[75vh] max-w-3xl px-6 py-10 lg:px-10 lg:py-12">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#F6F2EC]/12 bg-[#131115] px-4 py-2 text-xs font-medium text-[#D6CFC7] transition-colors hover:border-[#F6F2EC]/30 hover:text-[#F6F2EC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Home</span>
        </button>

        <div className="flex items-center gap-2">
          {(['privacy', 'dmca', 'disclaimer'] as LegalPageKind[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => onSwitchLegal(tab)}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                kind === tab
                  ? 'bg-[#FF6B57] text-[#0B0A0C]'
                  : 'border border-[#F6F2EC]/12 bg-[#131115] text-[#D6CFC7] hover:text-[#F6F2EC]'
              }`}
            >
              {tab === 'privacy' ? 'Privacy Policy' : tab === 'dmca' ? 'DMCA' : 'Disclaimer'}
            </button>
          ))}
        </div>
      </div>

      <article className="space-y-8 rounded-2xl border border-[#F6F2EC]/12 bg-[#131115] p-6 sm:p-10">
        <header className="border-b border-[#F6F2EC]/10 pb-6">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F6F2EC] sm:text-4xl">
            {doc.title}
          </h1>
          <p className="mt-2 text-xs text-[#8B8379]">{doc.updated}</p>
        </header>

        <div className="space-y-7">
          {doc.sections.map((section) => (
            <section key={section.heading} className="space-y-2.5">
              <h2 className="font-display text-lg font-semibold text-[#F6F2EC]">
                {section.heading}
              </h2>
              {section.body.map((paragraph, idx) => (
                <p key={idx} className="text-sm leading-relaxed text-[#D6CFC7]">
                  {paragraph}
                </p>
              ))}
            </section>
          ))}
        </div>
      </article>
    </div>
  );
}
