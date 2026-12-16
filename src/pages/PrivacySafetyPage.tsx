import { ArrowLeft, EyeOff, Lock, PhoneOff, Server, ShieldAlert } from 'lucide-react';
import { siteConfig } from '../config/siteConfig';
import { EmergencyBanner } from '../components/EmergencyBanner';

interface PrivacySafetyPageProps {
  onBackHome: (sectionId?: string) => void;
}

export function PrivacySafetyPage({ onBackHome }: PrivacySafetyPageProps) {
  return (
    <div className="bg-transparent">
      <section className="bg-sanctuary-gradient border-b border-[#E9D5FF]/12 py-10 sm:py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onBackHome();
            }}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium text-[#FFC66D] hover:text-[#FFF8FC] hover:underline underline-offset-4"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Home
          </a>

          <p className="mt-4 text-sm font-medium text-[#F044A7] sm:mt-6">Privacy &amp; Safety</p>
          <h1 className="mt-1.5 font-display text-2xl font-medium tracking-tight text-[#FFF8FC] sm:mt-2 sm:text-5xl">
            Honest Privacy, Clear Boundaries, and Safety First
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#E9D5FF] sm:mt-5 sm:text-lg">
            We believe emotional trust requires plain truth—especially about what this website
            collects, what standard internet infrastructure logs, and what peer listening can and
            cannot replace.
          </p>
        </div>
      </section>

      <section className="bg-[#130B26]/70 py-10 sm:py-16">
        <div className="mx-auto max-w-4xl space-y-6 px-4 sm:space-y-8 sm:px-6 lg:px-8">
          {/* 1. No Accounts or Intentional Personal Collection */}
          <article className="rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/90 p-5 sm:p-8">
            <div className="flex items-center gap-3">
              <EyeOff className="h-5 w-5 shrink-0 text-[#F044A7]" aria-hidden="true" />
              <h2 className="font-display text-xl font-medium text-[#FFF8FC] sm:text-2xl">
                1. No Accounts, Logins, or Intentional Data Harvesting
              </h2>
            </div>
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#E9D5FF] sm:text-base">
              <p>
                UNHEARD does not require you to create an account or submit your legal name on this
                website. We do not set tracking cookies, run behavioral ad trackers, third-party
                marketing pixels, or user profiling databases, and UNHEARD does not record or
                archive visitor audio. Microphone permission is requested only if you explicitly
                start voice mode in the optional AI Voice Companion (typed text mode works with zero
                microphone access). In voice mode, your browser or OS speech vendor converts
                microphone audio into text; when you send a message, that text, up to 10 recent
                turns from your open tab, and an optional mood label pass through UNHEARD&apos;s
                server to Google&apos;s Gemini API to generate a reply. UNHEARD stores no persistent
                transcript database—the visible conversation, Comfort &amp; Accessibility toggles,
                and temporary &ldquo;Let It Out&rdquo; writing stay in your open browser tab&apos;s
                memory and clear on <em>Clear Chat</em> or page refresh. Browser{' '}
                <code className="rounded bg-[#130B26] px-1.5 py-0.5 text-xs text-[#FFC66D]">
                  localStorage
                </code>{' '}
                is untouched unless you explicitly check &ldquo;Remember sound settings&rdquo; in
                the optional Sound Sanctuary controls.
              </p>
              <p>
                When you choose an optional mood check-in or write in &ldquo;Let It Out,&rdquo;
                those stay strictly in your browser tab&apos;s memory and are never saved with
                contact requests. When you fill out and submit the{' '}
                <strong className="font-semibold text-[#FFF8FC]">Request a Conversation</strong> form
                after checking the consent box, only the contact-request details you enter there
                (preferred method, optional alias, optional callback number, reply email if given,
                requested window/timezone, and optional short note) are sent over HTTPS to
                UNHEARD&apos;s server so an email notification can be sent to the owner. If the
                server&apos;s email provider is not configured, the form tells you honestly rather
                than faking submission and offers an optional draft in your own email app. When an
                owner passcode is configured on the server, submitted requests are also held in a
                restricted, owner-only short-retention queue until manually deleted or automatically
                expired (or cleared when an ephemeral server container restarts/redeploys). A
                callback phone number is always optional; email-only requests never require a phone
                number, and preferred times remain unconfirmed requests until UNHEARD replies.
                The optional Feedback form prepares a local draft in your own email app.
              </p>
            </div>
          </article>

          {/* 2. Honest Limits — No Claim of Absolute Anonymity */}
          <article className="rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/90 p-5 sm:p-8">
            <div className="flex items-center gap-3">
              <Server className="h-5 w-5 shrink-0 text-[#FF795C]" aria-hidden="true" />
              <h2 className="font-display text-xl font-medium text-[#FFF8FC] sm:text-2xl">
                2. Technical Logs &amp; Why We Do Not Claim Absolute Anonymity
              </h2>
            </div>
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#E9D5FF] sm:text-base">
              <p>
                We will never mislead you by promising &ldquo;100% untraceable anonymity.&rdquo; No
                standard website or email exchange can guarantee that. Specifically:
              </p>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong className="font-semibold text-[#FFF8FC]">Hosting &amp; network logs:</strong>{' '}
                  Like virtually all websites, the application server, hosting provider, reverse
                  proxy, or CDN serving this site and its AI routes may automatically record
                  standard technical HTTP logs—such as your IP address, browser user-agent,
                  requested URL, status code, and timestamp—for security, abuse prevention, and
                  uptime operations. UNHEARD avoids logging chat text or{' '}
                  <code className="rounded bg-[#130B26] px-1.5 py-0.5 text-xs text-[#FFC66D]">
                    GEMINI_API_KEY
                  </code>
                  , and keeps temporary in-memory rate-limit timestamps for up to 60 seconds to
                  protect capacity.
                </li>
                <li>
                  <strong className="font-semibold text-[#FFF8FC]">
                    Browser speech recognition &amp; AI processing:
                  </strong>{' '}
                  If you use browser speech input, your browser or operating system vendor (such as
                  Google, Apple, or Microsoft) processes microphone audio to transcribe speech. If
                  you chat with the AI Companion, submitted messages and recent tab context are
                  processed by Google&apos;s Gemini API under Google&apos;s API terms. Please avoid
                  entering passwords, government IDs, or financial information.
                </li>
                <li>
                  <strong className="font-semibold text-[#FFF8FC]">
                    Third-party typography &amp; external links:
                  </strong>{' '}
                  This site loads display and body fonts from Google Fonts (
                  <code className="rounded bg-[#130B26] px-1.5 py-0.5 text-xs text-[#FFC66D]">
                    fonts.googleapis.com
                  </code>{' '}
                  and{' '}
                  <code className="rounded bg-[#130B26] px-1.5 py-0.5 text-xs text-[#FFC66D]">
                    fonts.gstatic.com
                  </code>
                  ), which means your browser sends standard network connection headers (including
                  your IP address and user-agent) to Google when fetching font files. We enforce a{' '}
                  <code className="rounded bg-[#130B26] px-1.5 py-0.5 text-xs text-[#FFC66D]">
                    no-referrer
                  </code>{' '}
                  policy so your page URL is withheld from external destinations, and any external
                  crisis directory you choose to open (such as{' '}
                  <span className="font-medium text-[#FFF8FC]">findahelpline.com</span>) is governed
                  by that external site&apos;s privacy policy.
                </li>
                <li>
                  <strong className="font-semibold text-[#FFF8FC]">
                    Contact requests, email delivery &amp; owner inbox:
                  </strong>{' '}
                  When you submit the Request a Conversation form, UNHEARD&apos;s server validates
                  the request (including basic anti-spam and rate-limit checks) and transmits your
                  submitted contact details to the owner via the server&apos;s configured email
                  provider (or, if you instead email{' '}
                  <span className="font-medium text-[#FFC66D] break-all">
                    {siteConfig.contactEmail}
                  </span>{' '}
                  directly, your email app sends it). Any reply email address, optional alias, or
                  optional callback phone number you include is visible to the owner and processed by
                  the email service. If the restricted owner inbox is enabled on the server, those
                  contact-request fields—and never AI chats, voice audio, &ldquo;Let It Out&rdquo;
                  notes, or mood check-ins—are held temporarily with automatic expiry and owner
                  delete controls. If you prefer not to share a phone number, choose &ldquo;Email
                  Reply Only&rdquo; or use a dedicated alias email address.
                </li>
                <li>
                  <strong className="font-semibold text-[#FFF8FC]">Voice call metadata:</strong> If
                  you send a callback number and the founder calls you back, your phone carrier or
                  calling service handles call connection metadata under its own privacy terms.
                </li>
              </ul>
            </div>
          </article>

          {/* 3. Zero Call Recording */}
          <article className="rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/90 p-5 sm:p-8">
            <div className="flex items-center gap-3">
              <PhoneOff className="h-5 w-5 shrink-0 text-[#F044A7]" aria-hidden="true" />
              <h2 className="font-display text-xl font-medium text-[#FFF8FC] sm:text-2xl">
                3. Calls Are Never Recorded
              </h2>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-[#E9D5FF] sm:text-base">
              Voice conversations with the founder are strictly private, live human conversations.
              UNHEARD never records audio, never runs automated transcription, and never sells or
              publishes stories shared in confidence. We never publish the founder&apos;s personal
              mobile number on this website and never place automatic calls—voice callbacks happen
              only when you submit a request and the owner personally follows up.
            </p>
          </article>

          {/* 4. Peer Listening Scope & Safety */}
          <article className="rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/90 p-5 sm:p-8">
            <div className="flex items-center gap-3">
              <ShieldAlert className="h-5 w-5 shrink-0 text-[#FF795C]" aria-hidden="true" />
              <h2 className="font-display text-xl font-medium text-[#FFF8FC] sm:text-2xl">
                4. Scope of Support: AI Support Tool &amp; Peer Listening, Not Therapy or Emergency Care
              </h2>
            </div>
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#E9D5FF] sm:text-base">
              <p>
                UNHEARD offers two distinct support options: an optional automated AI Voice
                Companion and a voluntary peer emotional listening initiative. Neither the AI
                companion nor the founder is a licensed psychotherapist, psychologist, psychiatrist,
                physician, emergency dispatcher, or legal advisor.
              </p>
              <p>
                We do not diagnose conditions, prescribe treatment, provide crisis intervention, or
                guarantee immediate availability. Both visitors and the founder reserve the right to
                pause, decline, or end any conversation if boundaries are crossed or if professional
                clinical care is clearly needed.
              </p>
            </div>
          </article>

          {/* 5. Voluntary Appreciation & No Payment Data */}
          <article className="rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/90 p-5 sm:p-8">
            <div className="flex items-center gap-3">
              <Lock className="h-5 w-5 shrink-0 text-[#FFC66D]" aria-hidden="true" />
              <h2 className="font-display text-xl font-medium text-[#FFF8FC] sm:text-2xl">
                5. Optional Appreciation &amp; Payment Information
              </h2>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-[#E9D5FF] sm:text-base">
              UNHEARD does not collect credit cards, debit cards, or payment details on this
              website. When a valid UPI ID is configured by the founder, it is displayed solely for
              completely optional voluntary appreciation—and hidden otherwise. Using UNHEARD never
              requires any contribution.
            </p>
          </article>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <a
              href="/#request-conversation"
              onClick={(e) => {
                e.preventDefault();
                onBackHome('request-conversation');
              }}
              className="bg-aurora-cta inline-flex min-h-[44px] cursor-pointer items-center rounded-lg px-5 py-2.5 text-sm font-semibold text-[#130B26] shadow-[0_0_24px_rgba(240,68,167,0.42)]"
            >
              Request a Conversation
            </a>
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onBackHome();
              }}
              className="inline-flex min-h-[44px] cursor-pointer items-center rounded-lg border border-[#E9D5FF]/20 bg-[#241044] px-5 py-2.5 text-sm font-medium text-[#FFF8FC] transition-colors hover:border-[#F044A7]/55"
            >
              Return to Home Page
            </a>
          </div>
        </div>
      </section>

      <EmergencyBanner />
    </div>
  );
}
