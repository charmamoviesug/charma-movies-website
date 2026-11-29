import { ArrowLeft, CheckCircle2, Copy, Flag } from 'lucide-react';
import { useEffect, useState } from 'react';
import { reportTitleIssue } from '../services/movieApi';
import type { Movie } from '../types/movie';
import { TelegramIcon } from './BrandIcons';
import { TELEGRAM_COMMUNITY_URL } from './Footer';
import { SelectDropdown, type SelectOption } from './SelectDropdown';

interface ReportIssuePageProps {
  movie: Movie;
  onBack: () => void;
}

const ISSUE_CATEGORIES: ReadonlyArray<SelectOption> = [
  { value: 'Playback fails or buffers', label: 'Playback fails or buffers' },
  { value: 'Wrong audio or VJ track', label: 'Wrong audio or VJ track' },
  { value: 'Download issue', label: 'Download issue' },
  { value: 'Missing episodes', label: 'Missing episodes' },
  { value: 'Incorrect title or info', label: 'Incorrect title or info' },
];

export function ReportIssuePage({ movie, onBack }: ReportIssuePageProps) {
  const [category, setCategory] = useState<string>(ISSUE_CATEGORIES[0].value);
  const [details, setDetails] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);
  const [result, setResult] = useState<{
    reportId?: string;
    summaryText?: string;
    error?: string;
  } | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const buildReportSummary = (reportId?: string) =>
    [
      `Charma Movies Issue Report${reportId ? ` (${reportId})` : ''}`,
      `Title: ${movie.title}`,
      movie.serverLabel ? `Source: ${movie.serverLabel}` : null,
      `Issue: ${category}`,
      details.trim() ? `Details: ${details.trim()}` : null,
    ]
      .filter(Boolean)
      .join('\n');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setResult(null);
    try {
      const response = await reportTitleIssue({
        movieId: movie.id,
        title: movie.title,
        category,
        details,
      });
      const summaryText = buildReportSummary(response.reportId);
      try {
        await navigator.clipboard.writeText(summaryText);
        setCopiedSummary(true);
      } catch {
        // Ignore clipboard errors
      }
      setResult({ reportId: response.reportId, summaryText });
      setDetails('');
    } catch (err) {
      setResult({ error: (err as Error).message || 'Unable to submit issue report.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto min-h-[75vh] max-w-3xl px-6 py-10 lg:px-10 lg:py-12">
      <button
        type="button"
        onClick={onBack}
        className="mb-8 inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#F6F2EC]/12 bg-[#131115] px-4 py-2 text-xs font-medium text-[#D6CFC7] transition-colors hover:border-[#F6F2EC]/30 hover:text-[#F6F2EC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B57]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to {movie.title}</span>
      </button>

      <div className="rounded-2xl border border-[#F6F2EC]/12 bg-[#131115] p-6 sm:p-8">
        <div className="mb-6 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F6F2EC]/10 bg-[#1A171D] text-[#FF6B57]">
            <Flag className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#F6F2EC]">Report an Issue</h1>
            <p className="mt-1 text-sm text-[#B3ACA3]">
              Report playback, audio, or episode issues for{' '}
              <span className="text-[#F6F2EC]">{movie.title}</span> to our Telegram community.
            </p>
          </div>
        </div>

        {result?.reportId ? (
          <div className="space-y-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-5">
            <div className="flex items-center gap-2.5 text-emerald-300">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <p className="font-semibold text-sm">
                Report logged (<span className="font-mono tabular-nums">{result.reportId}</span>)
              </p>
            </div>
            <p className="text-xs text-[#D6CFC7]">
              {copiedSummary
                ? 'Your report summary has been copied to your clipboard. Open our Telegram community and paste it so our team can fix it quickly.'
                : 'Open our Telegram community to share this report directly with our support team.'}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={TELEGRAM_COMMUNITY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2.5 rounded-lg bg-[#229ED9] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E8EC3]"
              >
                <TelegramIcon className="h-5 w-5" />
                <span>Send to Telegram Community</span>
              </a>

              {result.summaryText && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(result.summaryText!);
                      setCopiedSummary(true);
                    } catch {
                      // Ignore
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#F6F2EC]/15 bg-[#1A171D] px-4 py-2.5 text-xs font-medium text-[#F6F2EC] hover:border-[#F6F2EC]/30 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{copiedSummary ? 'Copied Summary' : 'Copy Summary'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onBack}
                className="inline-flex min-h-[44px] items-center rounded-lg bg-[#FF6B57] px-5 py-2.5 text-sm font-semibold text-[#0B0A0C] hover:bg-[#FF806E] cursor-pointer"
              >
                Return to Info Screen
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="report-category" className="block text-xs font-medium text-[#D6CFC7] mb-2">
                Issue Type
              </label>
              <SelectDropdown
                id="report-category"
                ariaLabel="Issue Type"
                value={category}
                options={ISSUE_CATEGORIES}
                onChange={setCategory}
                fullWidth
                triggerClassName="!bg-[#0B0A0C] border-[#F6F2EC]/15"
              />
            </div>

            <div>
              <label htmlFor="report-notes" className="block text-xs font-medium text-[#D6CFC7] mb-2">
                Additional Details (optional)
              </label>
              <textarea
                id="report-notes"
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Describe the problem (for example: wrong episode audio, playback froze, or broken download)..."
                className="w-full rounded-xl border border-[#F6F2EC]/15 bg-[#0B0A0C] p-4 text-sm text-[#F6F2EC] placeholder:text-[#8B8379] focus:border-[#FF6B57] focus:outline-none"
              />
            </div>

            {result?.error && <p className="text-xs text-[#FF6B57]">{result.error}</p>}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <a
                href={TELEGRAM_COMMUNITY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#F6F2EC]/15 bg-[#1A171D] px-4 py-2.5 text-sm font-medium text-[#F6F2EC] transition-colors hover:border-[#229ED9]/60"
              >
                <TelegramIcon className="h-5 w-5" />
                <span>Report on Telegram</span>
              </a>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex min-h-[44px] items-center rounded-lg border border-[#F6F2EC]/15 bg-[#1A171D] px-5 py-2.5 text-sm font-medium text-[#F6F2EC] hover:border-[#F6F2EC]/30 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[44px] items-center rounded-lg bg-[#FF6B57] px-6 py-2.5 text-sm font-semibold text-[#0B0A0C] hover:bg-[#FF806E] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Submitting…' : 'Submit & Open Telegram'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
