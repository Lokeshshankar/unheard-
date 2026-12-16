import { ExternalLink, PhoneForwarded, ShieldAlert, ShieldCheck } from 'lucide-react';
import { EMERGENCY_RESOURCES } from '../data/content';

interface EmergencyBannerProps {
  onOpenPrivacyPage?: () => void;
}

export function EmergencyBanner({ onOpenPrivacyPage }: EmergencyBannerProps) {
  return (
    <section
      id="emergency-guidance"
      aria-labelledby="emergency-heading"
      className="border-b border-[#E9D5FF]/12 bg-[#130B26]/92 py-10 text-[#FFF8FC] sm:py-16"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Compact Privacy & Safety Strip (anchored at #privacy-safety) */}
        {onOpenPrivacyPage && (
          <div
            id="privacy-safety"
            className="mb-8 flex flex-col gap-3 rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/90 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
          >
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#FFC66D]" aria-hidden="true" />
              <div className="text-xs leading-relaxed text-[#E9D5FF] sm:text-sm">
                <p className="font-semibold text-[#FFF8FC]">
                  Privacy &amp; Safety — no accounts, no ad trackers, no saved transcript database
                </p>
                <p className="mt-0.5 text-[#E9D5FF]/90">
                  Optional AI chat uses browser speech recognition and Google&apos;s Gemini API via
                  our server; hosts may log HTTP metadata (such as IP addresses), and emails reveal
                  your address to the founder. AI support and peer listening only—never therapy or
                  emergency response.
                </p>
              </div>
            </div>

            <a
              href="/privacy-safety"
              onClick={(e) => {
                e.preventDefault();
                onOpenPrivacyPage();
              }}
              className="inline-flex min-h-[42px] w-full shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#F044A7]/45 bg-[#130B26]/85 px-4 py-2 text-xs font-medium text-[#FFC66D] transition-colors hover:border-[#F044A7] hover:bg-[#F044A7]/20 hover:text-[#FFF8FC] sm:w-auto sm:rounded-lg sm:text-sm whitespace-nowrap"
            >
              Read Full Privacy &amp; Safety Page
            </a>
          </div>
        )}

        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#FF795C]">
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Need Urgent Help?</span>
          </div>
          <h2
            id="emergency-heading"
            className="mt-1.5 font-display text-2xl font-medium tracking-tight text-[#FFF8FC] sm:text-3xl"
          >
            If you are in immediate danger, please contact local emergency services right away
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[#E9D5FF]">
            UNHEARD provides{' '}
            <strong className="font-semibold text-[#FFF8FC]">
              peer listening only—not professional therapy
            </strong>
            , counselling, or crisis care. The founder does not promise immediate replies and cannot
            manage mental health emergencies.
          </p>
        </div>

        {/* Verified Regional & International Resources */}
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {EMERGENCY_RESOURCES.map((resource) => (
            <div
              key={resource.region}
              className="flex flex-col justify-between rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/90 p-4 sm:p-5"
            >
              <div>
                <p className="text-xs font-medium text-[#FF795C]">{resource.region}</p>
                <h3 className="mt-1 font-display text-base font-medium text-[#FFF8FC] sm:text-lg">
                  {resource.service}
                </h3>

                <ul className="mt-3 space-y-1.5">
                  {resource.lines.map((line) => (
                    <li key={line.label}>
                      {line.telHref ? (
                        <a
                          href={line.telHref}
                          className="inline-flex min-h-[42px] w-full items-center gap-2 rounded-lg border border-[#E9D5FF]/15 bg-[#130B26]/85 px-3 py-1.5 text-xs font-semibold text-[#FFF8FC] transition-colors hover:border-[#F044A7]/55 hover:text-[#FFC66D] tabular-nums"
                        >
                          <PhoneForwarded
                            className="h-3.5 w-3.5 shrink-0 text-[#F044A7]"
                            aria-hidden="true"
                          />
                          <span>{line.label}</span>
                        </a>
                      ) : (
                        <span className="inline-flex min-h-[40px] items-center gap-2 text-xs font-semibold text-[#FFF8FC] tabular-nums">
                          <PhoneForwarded
                            className="h-3.5 w-3.5 shrink-0 text-[#F044A7]"
                            aria-hidden="true"
                          />
                          <span>{line.label}</span>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              <p className="mt-3 border-t border-[#E9D5FF]/12 pt-2.5 text-xs leading-relaxed text-[#E9D5FF]/78">
                {resource.details}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/85 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-[#E9D5FF] sm:text-sm">
            Outside these countries? Find verified free, confidential local crisis lines in over 175
            countries through Find A Helpline, or go to the nearest hospital emergency department.
          </p>
          <a
            href="https://findahelpline.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="bg-aurora-cta inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-center text-xs font-semibold text-[#130B26] shadow-[0_0_24px_rgba(240,68,167,0.4)] transition-shadow hover:shadow-[0_0_32px_rgba(255,121,92,0.6)] sm:w-auto sm:rounded-lg sm:text-sm sm:whitespace-nowrap"
          >
            <span>Find local crisis lines (findahelpline.com)</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}
