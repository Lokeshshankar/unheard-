import { useState } from 'react';
import { Check, Copy, Mail } from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { ActivePage } from './Header';
import {
  buildGmailComposeHref,
  copyTextToClipboard,
  isValidEmailAddress,
} from '../utils/mailto';

interface FooterProps {
  onNavigatePage: (page: ActivePage, sectionId?: string) => void;
}

export function Footer({ onNavigatePage }: FooterProps) {
  const [copiedEmail, setCopiedEmail] = useState(false);

  const handleCopyEmail = async () => {
    const ok = await copyTextToClipboard(siteConfig.contactEmail);
    if (ok) {
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2400);
    }
  };

  return (
    <footer className="relative z-10 border-t border-[#E9D5FF]/12 bg-[#130B26] pt-12 pb-[max(6rem,calc(env(safe-area-inset-bottom)+5rem))] text-[#E9D5FF] sm:pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+4.5rem))]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 border-b border-[#E9D5FF]/12 pb-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="font-display text-xl font-semibold text-[#FFF8FC]">
              {siteConfig.brandName} — {siteConfig.tagline}
            </p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#E9D5FF]/80">
              A free, human-to-human emotional listening initiative. Peer listening only—not
              therapy, medical advice, or emergency intervention.
            </p>
          </div>

          <div className="md:col-span-3">
            <h2 className="text-xs font-semibold tracking-wider text-[#F044A7] uppercase">
              Sections
            </h2>
            <ul className="mt-2 space-y-0.5 text-sm">
              <li>
                <a
                  href="/#ai-companion"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('home', 'ai-companion');
                  }}
                  className="inline-flex min-h-[44px] cursor-pointer items-center hover:text-[#FFF8FC] hover:underline underline-offset-4 sm:min-h-[36px]"
                >
                  AI Voice Companion
                </a>
              </li>
              <li>
                <a
                  href="/#emotional-entry"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('home', 'emotional-entry');
                  }}
                  className="inline-flex min-h-[44px] cursor-pointer items-center hover:text-[#FFF8FC] hover:underline underline-offset-4 sm:min-h-[36px]"
                >
                  Feelings Check-In
                </a>
              </li>
              <li>
                <a
                  href="/#let-it-out-space"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('home', 'let-it-out-space');
                  }}
                  className="inline-flex min-h-[44px] cursor-pointer items-center hover:text-[#FFF8FC] hover:underline underline-offset-4 sm:min-h-[36px]"
                >
                  Let It Out Space
                </a>
              </li>
              <li>
                <a
                  href="/#quiet-moment"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('home', 'quiet-moment');
                  }}
                  className="inline-flex min-h-[44px] cursor-pointer items-center hover:text-[#FFF8FC] hover:underline underline-offset-4 sm:min-h-[36px]"
                >
                  Quiet Moment
                </a>
              </li>
              <li>
                <a
                  href="/#how-it-works"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('home', 'how-it-works');
                  }}
                  className="inline-flex min-h-[44px] cursor-pointer items-center hover:text-[#FFF8FC] hover:underline underline-offset-4 sm:min-h-[36px]"
                >
                  How It Works
                </a>
              </li>
              <li>
                <a
                  href="/#request-conversation"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('home', 'request-conversation');
                  }}
                  className="inline-flex min-h-[44px] cursor-pointer items-center hover:text-[#FFF8FC] hover:underline underline-offset-4 sm:min-h-[36px]"
                >
                  Request a Conversation
                </a>
              </li>
              <li>
                <a
                  href="/#wall-of-kindness"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('home', 'wall-of-kindness');
                  }}
                  className="inline-flex min-h-[44px] cursor-pointer items-center hover:text-[#FFF8FC] hover:underline underline-offset-4 sm:min-h-[36px]"
                >
                  Wall of Kindness
                </a>
              </li>
              <li>
                <a
                  href="/#constellation-of-hope"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('home', 'constellation-of-hope');
                  }}
                  className="inline-flex min-h-[44px] cursor-pointer items-center hover:text-[#FFF8FC] hover:underline underline-offset-4 sm:min-h-[36px]"
                >
                  Constellation of Hope
                </a>
              </li>
              <li>
                <a
                  href="/#about"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('home', 'about');
                  }}
                  className="inline-flex min-h-[44px] cursor-pointer items-center hover:text-[#FFF8FC] hover:underline underline-offset-4 sm:min-h-[36px]"
                >
                  About
                </a>
              </li>
              <li>
                <a
                  href="/#faq"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('home', 'faq');
                  }}
                  className="inline-flex min-h-[44px] cursor-pointer items-center hover:text-[#FFF8FC] hover:underline underline-offset-4 sm:min-h-[36px]"
                >
                  Frequently Asked Questions
                </a>
              </li>
              <li>
                <a
                  href="/privacy-safety"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigatePage('privacy');
                  }}
                  className="inline-flex min-h-[44px] cursor-pointer items-center hover:text-[#FFF8FC] hover:underline underline-offset-4 sm:min-h-[36px]"
                >
                  Privacy &amp; Safety Page
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4">
            <h2 className="text-xs font-semibold tracking-wider text-[#FFC66D] uppercase">
              Public Listening Inbox
            </h2>
            <p className="mt-3 text-sm text-[#E9D5FF]/80">
              Sending an email reveals your email address to the founder. Personal mobile numbers
              are never published here.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              {isValidEmailAddress(siteConfig.contactEmail) ? (
                <>
                  <a
                    href={buildGmailComposeHref({
                      to: siteConfig.contactEmail.trim(),
                      subject: 'UNHEARD – Reaching Out',
                      body: '',
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open Gmail compose to ${siteConfig.contactEmail.trim()}`}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E9D5FF]/18 bg-[#241044] px-3.5 py-2 text-xs font-medium text-[#FFF8FC] hover:border-[#F044A7]/60 hover:text-[#FFC66D] break-all sm:min-h-[40px] sm:rounded-lg"
                  >
                    <Mail className="h-3.5 w-3.5 shrink-0 text-[#F044A7]" aria-hidden="true" />
                    {siteConfig.contactEmail.trim()}
                  </a>
                  <a
                    href={`mailto:${siteConfig.contactEmail.trim()}`}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E9D5FF]/18 bg-[#241044] px-3 py-2 text-xs font-medium text-[#E9D5FF] hover:border-[#F044A7]/60 hover:text-[#FFF8FC] sm:min-h-[40px] sm:rounded-lg"
                  >
                    Other Mail App
                  </a>
                </>
              ) : (
                <span className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E9D5FF]/18 bg-[#241044] px-3.5 py-2 text-xs font-medium text-[#E9D5FF] sm:min-h-[40px] sm:rounded-lg">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-[#F044A7]" aria-hidden="true" />
                  Contact email not configured
                </span>
              )}
              <button
                type="button"
                onClick={handleCopyEmail}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#E9D5FF]/18 bg-[#241044] px-3.5 py-2 text-xs font-medium text-[#FFF8FC] hover:border-[#F044A7]/60 sm:min-h-[40px] sm:rounded-lg"
              >
                {copiedEmail ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#FFC66D]" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-[#F044A7]" aria-hidden="true" />
                    Copy
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 text-xs text-[#E9D5FF]/75">
          <p>UNHEARD – A Voice That Listens · Free human-to-human listening</p>
          <div className="flex flex-wrap items-center gap-4">
            <p>No accounts · No call recording · No commercial tracking</p>
            <a
              href="/owner-requests"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePage('owner');
              }}
              className="underline underline-offset-4 text-[#E9D5FF]/65 transition-colors hover:text-[#FFC66D]"
            >
              Owner Inbox
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
