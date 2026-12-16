import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Menu, ShieldAlert, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import { siteConfig } from '../config/siteConfig';
import { useComfort } from '../context/ComfortContext';
import { UnheardLogo } from './UnheardLogo';

export type ActivePage = 'home' | 'privacy' | 'owner';

interface HeaderProps {
  activePage: ActivePage;
  onNavigatePage: (page: ActivePage, sectionId?: string) => void;
}

export function Header({ activePage, onNavigatePage }: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const osReducedMotion = useReducedMotion();
  const { settings } = useComfort();
  const motionPaused = Boolean(osReducedMotion || settings.reduceMotion || settings.simplifiedMode);

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });
  const closeDrawerButtonRef = useRef<HTMLButtonElement>(null);
  const openDrawerButtonRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeDrawerButtonRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMobileMenuOpen(false);
        openDrawerButtonRef.current?.focus();
        return;
      }

      if (e.key === 'Tab' && sheetRef.current) {
        const focusables = Array.from(
          sheetRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [mobileMenuOpen]);

  const handleLinkClick = (page: ActivePage, sectionId?: string) => {
    setMobileMenuOpen(false);
    onNavigatePage(page, sectionId);
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#E9D5FF]/12 bg-[#130B26]/95 shadow-[0_6px_30px_rgba(19,11,38,0.65)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5 sm:gap-6 sm:px-6 sm:py-3.5 lg:px-8">
          {/* Brand logo */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('home', 'top');
            }}
            aria-label={`${siteConfig.brandName} — ${siteConfig.tagline}, return to top`}
            className="inline-flex items-center rounded-lg py-0.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#FFC66D]"
          >
            <UnheardLogo size="sm" />
          </a>

          {/* Single-line Desktop Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center text-xs font-medium text-[#E9D5FF] lg:flex lg:gap-3.5 xl:gap-5 xl:text-sm"
          >
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick('home', 'top');
              }}
              aria-current={activePage === 'home' ? 'page' : undefined}
              className="underline-offset-4 transition-colors hover:text-[#FFF8FC] hover:underline whitespace-nowrap shrink-0"
            >
              Home
            </a>
            <a
              href="/#ai-companion"
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick('home', 'ai-companion');
              }}
              className="underline-offset-4 transition-colors hover:text-[#FFF8FC] hover:underline whitespace-nowrap shrink-0"
            >
              AI Voice
            </a>
            <a
              href="/#emotional-entry"
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick('home', 'emotional-entry');
              }}
              className="underline-offset-4 transition-colors hover:text-[#FFF8FC] hover:underline whitespace-nowrap shrink-0"
            >
              Feelings
            </a>
            <a
              href="/#let-it-out-space"
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick('home', 'let-it-out-space');
              }}
              className="underline-offset-4 transition-colors hover:text-[#FFF8FC] hover:underline whitespace-nowrap shrink-0"
            >
              Let It Out
            </a>
            <a
              href="/#quiet-moment"
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick('home', 'quiet-moment');
              }}
              className="underline-offset-4 transition-colors hover:text-[#FFF8FC] hover:underline whitespace-nowrap shrink-0"
            >
              Quiet Moment
            </a>
            <a
              href="/#wall-of-kindness"
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick('home', 'wall-of-kindness');
              }}
              className="underline-offset-4 transition-colors hover:text-[#FFF8FC] hover:underline whitespace-nowrap shrink-0"
            >
              Kindness
            </a>
            <a
              href="/#faq"
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick('home', 'faq');
              }}
              className="underline-offset-4 transition-colors hover:text-[#FFF8FC] hover:underline whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
            <a
              href="/privacy-safety"
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick('privacy');
              }}
              aria-current={activePage === 'privacy' ? 'page' : undefined}
              className={`cursor-pointer underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                activePage === 'privacy'
                  ? 'font-semibold text-[#FFC66D] underline'
                  : 'hover:text-[#FFF8FC] hover:underline'
              }`}
            >
              Privacy &amp; Safety
            </a>
          </nav>

          {/* Primary CTA + Mobile Drawer Button */}
          <div className="flex items-center gap-2 shrink-0 sm:gap-2.5">
            <a
              href="/#request-conversation"
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick('home', 'request-conversation');
              }}
              className="bg-aurora-cta inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-lg px-3.5 py-1.5 text-xs font-semibold text-[#130B26] shadow-[0_0_24px_rgba(240,68,167,0.45)] transition-all duration-150 hover:shadow-[0_0_32px_rgba(255,121,92,0.65)] active:scale-[0.985] sm:px-4 sm:py-2 sm:text-sm whitespace-nowrap shrink-0"
            >
              <span className="sm:hidden">Reach Out</span>
              <span className="hidden sm:inline">Request a Conversation</span>
            </a>

            <button
              ref={openDrawerButtonRef}
              type="button"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-sheet"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-[#E9D5FF]/20 bg-[#241044] text-[#FFF8FC] transition-colors hover:border-[#F044A7]/60 hover:text-[#FFC66D] active:scale-[0.97] lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Reading-progress hairline */}
        <div className="h-[2px] w-full bg-transparent" aria-hidden="true">
          <motion.div
            className="h-full origin-left bg-gradient-to-r from-[#8B5CF6] via-[#F044A7] to-[#FFC66D]"
            style={{ scaleX: motionPaused ? scrollYProgress : smoothProgress }}
          />
        </div>
      </header>

      {/* Mobile & Tablet Thumb-Zone Bottom Sheet Navigation */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            id="mobile-nav-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation menu"
            initial={motionPaused ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={motionPaused ? undefined : { opacity: 0 }}
            transition={{ duration: motionPaused ? 0 : 0.2 }}
            className="fixed inset-0 z-50 flex items-end bg-[#130B26]/85 lg:hidden"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setMobileMenuOpen(false);
                openDrawerButtonRef.current?.focus();
              }
            }}
          >
            <motion.div
              ref={sheetRef}
              initial={motionPaused ? false : { y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={motionPaused ? undefined : { y: 32, opacity: 0 }}
              transition={{ duration: motionPaused ? 0 : 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="pb-safe max-h-[85vh] w-full overflow-y-auto rounded-t-3xl border-t border-[#E9D5FF]/15 bg-[#241044] px-5 pt-3 shadow-2xl"
            >
              <div
                aria-hidden="true"
                className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#E9D5FF]/25"
              />

              <div className="flex items-center justify-between border-b border-[#E9D5FF]/12 pb-3">
                <UnheardLogo size="sm" suffix="Menu" />
                <button
                  ref={closeDrawerButtonRef}
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openDrawerButtonRef.current?.focus();
                  }}
                  className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-[#E9D5FF]/20 bg-[#130B26] text-[#FFF8FC] hover:border-[#F044A7]/60"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <nav aria-label="Mobile navigation" className="mt-2 divide-y divide-[#E9D5FF]/10">
                {[
                  { label: 'Home', href: '/', page: 'home' as const, section: 'top' },
                  {
                    label: 'AI Voice Companion',
                    href: '/#ai-companion',
                    page: 'home' as const,
                    section: 'ai-companion',
                  },
                  {
                    label: 'Feelings Check-In',
                    href: '/#emotional-entry',
                    page: 'home' as const,
                    section: 'emotional-entry',
                  },
                  {
                    label: 'Let It Out — Writing Space',
                    href: '/#let-it-out-space',
                    page: 'home' as const,
                    section: 'let-it-out-space',
                  },
                  {
                    label: 'Quiet Moment & Sound Sanctuary',
                    href: '/#quiet-moment',
                    page: 'home' as const,
                    section: 'quiet-moment',
                  },
                  {
                    label: 'How It Works',
                    href: '/#how-it-works',
                    page: 'home' as const,
                    section: 'how-it-works',
                  },
                  {
                    label: 'Wall of Kindness',
                    href: '/#wall-of-kindness',
                    page: 'home' as const,
                    section: 'wall-of-kindness',
                  },
                  {
                    label: 'Constellation of Hope',
                    href: '/#constellation-of-hope',
                    page: 'home' as const,
                    section: 'constellation-of-hope',
                  },
                  { label: 'About & FAQ', href: '/#faq', page: 'home' as const, section: 'faq' },
                  {
                    label: 'Appreciation & Feedback',
                    href: '/#appreciation',
                    page: 'home' as const,
                    section: 'appreciation',
                  },
                  {
                    label: 'Privacy & Safety',
                    href: '/privacy-safety',
                    page: 'privacy' as const,
                    section: undefined,
                  },
                ].map((item) => (
                  <a
                    key={item.label}
                    href={item.href}
                    onClick={(e) => {
                      e.preventDefault();
                      handleLinkClick(item.page, item.section);
                    }}
                    aria-current={item.page === 'privacy' && activePage === 'privacy' ? 'page' : undefined}
                    className="flex min-h-[48px] w-full cursor-pointer items-center justify-between px-1 text-left text-base font-medium text-[#FFF8FC] transition-colors hover:text-[#FFC66D]"
                  >
                    <span>{item.label}</span>
                    <ChevronRight className="h-4 w-4 text-[#F044A7]" aria-hidden="true" />
                  </a>
                ))}
              </nav>

              <div className="mt-4 space-y-2.5 border-t border-[#E9D5FF]/12 pt-4">
                <a
                  href="/#request-conversation"
                  onClick={(e) => {
                    e.preventDefault();
                    handleLinkClick('home', 'request-conversation');
                  }}
                  className="bg-aurora-cta flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-xl px-4 py-3 text-base font-semibold text-[#130B26] shadow-[0_0_24px_rgba(240,68,167,0.42)] transition-all active:scale-[0.985]"
                >
                  Request a Conversation
                </a>

                <a
                  href="/#emergency-guidance"
                  onClick={(e) => {
                    e.preventDefault();
                    handleLinkClick('home', 'emergency-guidance');
                  }}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E9D5FF]/20 bg-[#130B26]/85 px-4 py-2.5 text-sm font-medium text-[#FFF8FC] hover:border-[#FF795C]/65"
                >
                  <ShieldAlert className="h-4 w-4 text-[#FF795C]" aria-hidden="true" />
                  Need Urgent Crisis Help?
                </a>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
