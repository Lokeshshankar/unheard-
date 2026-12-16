import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { siteConfig } from './config/siteConfig';
import { OG_IMAGE_PATH, PAGE_SEO } from './seo/metadata';
import { ComfortProvider, useComfort } from './context/ComfortContext';
import { Header, ActivePage } from './components/Header';
import { Hero } from './components/Hero';
import { AiVoiceCompanion } from './components/AiVoiceCompanion';
import { EmotionalEntrySection, MOOD_OPTIONS } from './components/EmotionalEntrySection';
import { LetItOutSection } from './components/LetItOutSection';
import { QuietMomentSection } from './components/QuietMomentSection';
import { StorytellingChapters } from './components/StorytellingChapters';
import { HowItWorks } from './components/HowItWorks';
import {
  RequestConversation,
  ConversationFormat,
} from './components/RequestConversation';
import { WallOfKindness } from './components/WallOfKindness';
import { ConstellationOfHope } from './components/ConstellationOfHope';
import { AboutSection } from './components/AboutSection';
import { FaqSection } from './components/FaqSection';
import { SupportAndFeedback } from './components/SupportAndFeedback';
import { EmergencyBanner } from './components/EmergencyBanner';
import { VoiceCallModal } from './components/VoiceCallModal';
import { Footer } from './components/Footer';
import { ScrollChapterRail } from './components/ScrollChapterRail';
import { CinematicCursor } from './components/CinematicCursor';
import { FloatingAudioControl } from './components/FloatingAudioControl';
import { ComfortSettingsControl } from './components/ComfortSettingsControl';
import { CosmicLoaderOverlay } from './components/CosmicLoaderOverlay';
import { PrivacySafetyPage } from './pages/PrivacySafetyPage';
import { OwnerRequestsPage } from './pages/OwnerRequestsPage';
import { ambientSoundEngine } from './audio/ambientSoundEngine';

const ListeningUniverse3D = lazy(() => import('./components/ListeningUniverse3D'));

function getActivePageFromLocation(): ActivePage {
  if (typeof window === 'undefined') return 'home';
  const normalizedPath = window.location.pathname.replace(/\/+$/, '') || '/';
  if (normalizedPath === '/privacy-safety' || window.location.hash === '#privacy-page') {
    return 'privacy';
  }
  if (normalizedPath === '/owner-requests') {
    return 'owner';
  }
  return 'home';
}

function upsertMetaTag(attrName: 'name' | 'property', attrValue: string, content: string): void {
  let el = document.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href: string): void {
  let el = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function UnheardAppContent() {
  const { settings } = useComfort();
  const [activePage, setActivePage] = useState<ActivePage>(getActivePageFromLocation);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [conversationFormat, setConversationFormat] = useState<ConversationFormat>('voice');
  const [selectedMoodId, setSelectedMoodId] = useState<string | null>(null);
  const [selectedCheckInPrompt, setSelectedCheckInPrompt] = useState<string | null>(null);
  const [carriedWritingNote, setCarriedWritingNote] = useState('');
  const [loaderVisible, setLoaderVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (!loaderVisible) return;
    const timer = window.setTimeout(() => setLoaderVisible(false), 680);
    return () => window.clearTimeout(timer);
  }, [loaderVisible]);

  useEffect(() => {
    return () => {
      ambientSoundEngine.dispose();
    };
  }, []);

  useEffect(() => {
    const seo = PAGE_SEO[activePage];
    const origin = siteConfig.siteUrl || window.location.origin;
    const canonicalUrl = `${origin}${seo.path}`;
    const ogImageUrl = `${origin}${OG_IMAGE_PATH}`;

    document.title = seo.title;
    upsertMetaTag('name', 'robots', activePage === 'owner' ? 'noindex, nofollow' : 'index, follow');
    upsertMetaTag('name', 'description', seo.description);
    upsertMetaTag('property', 'og:title', seo.ogTitle);
    upsertMetaTag('property', 'og:description', seo.ogDescription);
    upsertMetaTag('property', 'og:url', canonicalUrl);
    upsertMetaTag('property', 'og:image', ogImageUrl);
    upsertMetaTag('name', 'twitter:title', seo.twitterTitle);
    upsertMetaTag('name', 'twitter:description', seo.twitterDescription);
    upsertMetaTag('name', 'twitter:image', ogImageUrl);
    upsertCanonicalLink(canonicalUrl);
  }, [activePage]);

  const scrollToSection = useCallback(
    (sectionId?: string) => {
      const behavior: ScrollBehavior =
        settings.reduceMotion || settings.simplifiedMode ? 'auto' : 'smooth';
      if (!sectionId || sectionId === 'top') {
        window.scrollTo({ top: 0, behavior });
        return;
      }
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior, block: 'start' });
      }
    },
    [settings.reduceMotion, settings.simplifiedMode]
  );

  useEffect(() => {
    const syncFromLocation = () => {
      const nextPage = getActivePageFromLocation();
      setActivePage(nextPage);
      if (nextPage === 'privacy' || nextPage === 'owner') {
        window.scrollTo({
          top: 0,
          behavior: settings.reduceMotion || settings.simplifiedMode ? 'auto' : 'smooth',
        });
      } else {
        const hashId = window.location.hash.replace('#', '');
        window.requestAnimationFrame(() => {
          scrollToSection(hashId || 'top');
        });
      }
    };
    window.addEventListener('hashchange', syncFromLocation);
    window.addEventListener('popstate', syncFromLocation);
    return () => {
      window.removeEventListener('hashchange', syncFromLocation);
      window.removeEventListener('popstate', syncFromLocation);
    };
  }, [scrollToSection, settings.reduceMotion, settings.simplifiedMode]);

  const handleNavigatePage = useCallback(
    (page: ActivePage, sectionId?: string) => {
      if (page === 'privacy' || page === 'owner') {
        setActivePage(page);
        const targetPath = page === 'privacy' ? '/privacy-safety' : '/owner-requests';
        const normalizedPath = window.location.pathname.replace(/\/+$/, '') || '/';
        if (normalizedPath !== targetPath) {
          window.history.pushState(null, '', targetPath);
        }
        window.scrollTo({
          top: 0,
          behavior: settings.reduceMotion || settings.simplifiedMode ? 'auto' : 'smooth',
        });
        return;
      }

      const switchingFromSubpage = activePage !== 'home';
      setActivePage('home');
      const targetUrl = sectionId && sectionId !== 'top' ? `/#${sectionId}` : '/';
      if (`${window.location.pathname}${window.location.hash}` !== targetUrl) {
        window.history.pushState(null, '', targetUrl);
      }

      if (switchingFromSubpage) {
        window.requestAnimationFrame(() => {
          window.setTimeout(() => scrollToSection(sectionId), 260);
        });
      } else {
        scrollToSection(sectionId);
      }
    },
    [activePage, scrollToSection, settings.reduceMotion, settings.simplifiedMode]
  );

  const handleFocusConversationForm = useCallback(() => {
    handleNavigatePage('home', 'request-conversation');
    window.setTimeout(() => {
      const focusTarget =
        document.getElementById('request-phone') ?? document.getElementById('request-message');
      focusTarget?.focus();
    }, 350);
  }, [handleNavigatePage]);

  const handleProceedToVoiceRequest = () => {
    setVoiceModalOpen(false);
    setConversationFormat('voice');
    handleFocusConversationForm();
  };

  const handleCarryWritingToRequest = useCallback(
    (writtenNote: string) => {
      if (writtenNote) {
        setCarriedWritingNote(writtenNote);
      }
      handleFocusConversationForm();
    },
    [handleFocusConversationForm]
  );

  useEffect(() => {
    if (activePage !== 'home' || voiceModalOpen) return;

    const CHAPTER_IDS = [
      'story-let-it-out',
      'story-not-alone',
      'story-someone-listening',
      'story-no-judgment',
      'story-start',
    ] as const;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          Boolean(
            target.closest(
              'button, a, summary, details, [role="button"], [role="switch"], [role="slider"], [role="dialog"], [role="alertdialog"]'
            )
          ))
      ) {
        return;
      }

      if (event.key === '0') {
        handleNavigatePage('home', 'top');
        window.dispatchEvent(
          new CustomEvent('unheard:live-pulse', {
            detail: { x: 0.25, y: 0.1, strength: 1.0 },
          })
        );
        return;
      }

      if (event.key >= '1' && event.key <= '5') {
        const idx = Number(event.key) - 1;
        const sectionId = CHAPTER_IDS[idx];
        if (sectionId) {
          handleNavigatePage('home', sectionId);
          window.dispatchEvent(
            new CustomEvent('unheard:live-pulse', {
              detail: {
                x: idx % 2 === 0 ? -0.55 : 0.55,
                y: 0.25 - idx * 0.12,
                strength: 1.0,
              },
            })
          );
        }
        return;
      }

      if (event.key === 'w' || event.key === 'W') {
        window.dispatchEvent(
          new CustomEvent('unheard:live-pulse', {
            detail: { x: 0, y: 0.12, strength: 1.15 },
          })
        );
        return;
      }

      if (target?.closest('[data-diorama-stage]')) return;

      if (event.key === 'ArrowLeft') {
        window.dispatchEvent(
          new CustomEvent('unheard:live-pulse', {
            detail: { x: -0.7, y: 0.1, strength: 0.72 },
          })
        );
      } else if (event.key === 'ArrowRight') {
        window.dispatchEvent(
          new CustomEvent('unheard:live-pulse', {
            detail: { x: 0.7, y: 0.1, strength: 0.72 },
          })
        );
      } else if (event.key === 'ArrowUp') {
        window.dispatchEvent(
          new CustomEvent('unheard:live-pulse', {
            detail: { x: 0, y: 0.65, strength: 0.62 },
          })
        );
      } else if (event.key === 'ArrowDown') {
        window.dispatchEvent(
          new CustomEvent('unheard:live-pulse', {
            detail: { x: 0, y: -0.65, strength: 0.62 },
          })
        );
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePage, voiceModalOpen, handleNavigatePage]);

  const motionPolicy = settings.reduceMotion || settings.simplifiedMode ? 'always' : 'user';

  return (
    <MotionConfig reducedMotion={motionPolicy}>
      <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#130B26] text-[#FFF8FC]">
        <Suspense
          fallback={
            <div
              aria-hidden="true"
              className="bg-universe-fallback pointer-events-none fixed inset-0 z-0"
            />
          }
        >
          <ListeningUniverse3D />
        </Suspense>

        <CinematicCursor />

        <CosmicLoaderOverlay visible={loaderVisible && !settings.reduceMotion && !settings.simplifiedMode} />

        {/* Accessible skip link for keyboard users */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#FFC66D] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#130B26]"
        >
          Skip to main content
        </a>

        <Header activePage={activePage} onNavigatePage={handleNavigatePage} />

        {activePage === 'home' && (
          <ScrollChapterRail onJump={(sectionId) => handleNavigatePage('home', sectionId)} />
        )}

        <main id="main-content" className="relative z-10 flex-1">
          <AnimatePresence mode="wait">
            {activePage === 'privacy' ? (
              <motion.div
                key="privacy-page"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
              >
                <PrivacySafetyPage
                  onBackHome={(sectionId) => handleNavigatePage('home', sectionId)}
                />
              </motion.div>
            ) : activePage === 'owner' ? (
              <motion.div
                key="owner-page"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
              >
                <OwnerRequestsPage
                  onBackHome={(sectionId) => handleNavigatePage('home', sectionId)}
                />
              </motion.div>
            ) : (
              <motion.div
                key="home-page"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
              >
                <Hero
                  onExploreFeelingsClick={() => handleNavigatePage('home', 'emotional-entry')}
                  onAiCompanionClick={() => handleNavigatePage('home', 'ai-companion')}
                  onRequestClick={handleFocusConversationForm}
                  onHowItWorksClick={() => handleNavigatePage('home', 'how-it-works')}
                  onOpenVoiceCallInfo={() => setVoiceModalOpen(true)}
                  onEmergencyClick={() => handleNavigatePage('home', 'emergency-guidance')}
                />
                <AiVoiceCompanion
                  moodContext={
                    selectedMoodId
                      ? (MOOD_OPTIONS.find((m) => m.id === selectedMoodId)?.label ?? null)
                      : null
                  }
                  onTalkToHuman={handleFocusConversationForm}
                  onCrisisResourcesClick={() => handleNavigatePage('home', 'emergency-guidance')}
                />
                <EmotionalEntrySection
                  selectedMoodId={selectedMoodId}
                  onSelectMood={setSelectedMoodId}
                  selectedCheckInPrompt={selectedCheckInPrompt}
                  onSelectCheckInPrompt={setSelectedCheckInPrompt}
                  onContinueToRequest={handleFocusConversationForm}
                  onSkipSection={() => handleNavigatePage('home', 'let-it-out-space')}
                />
                <LetItOutSection onCarryToConversation={handleCarryWritingToRequest} />
                <QuietMomentSection
                  onExitToNext={() => handleNavigatePage('home', 'story-let-it-out')}
                />
                <StorytellingChapters onRequestClick={handleFocusConversationForm} />
                <HowItWorks />
                <RequestConversation
                  format={conversationFormat}
                  onFormatChange={setConversationFormat}
                  selectedMoodId={selectedMoodId}
                  onClearMood={() => setSelectedMoodId(null)}
                  selectedCheckInPrompt={selectedCheckInPrompt}
                  onClearCheckInPrompt={() => setSelectedCheckInPrompt(null)}
                  carriedWritingNote={carriedWritingNote}
                  onClearCarriedWriting={() => setCarriedWritingNote('')}
                  onOpenVoiceCallInfo={() => setVoiceModalOpen(true)}
                  onOpenPrivacyPage={() => handleNavigatePage('privacy')}
                />
                <WallOfKindness
                  onShareFeedbackClick={() => handleNavigatePage('home', 'feedback')}
                />
                <ConstellationOfHope />
                <AboutSection />
                <FaqSection />
                <SupportAndFeedback />
                <EmergencyBanner onOpenPrivacyPage={() => handleNavigatePage('privacy')} />
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        <Footer onNavigatePage={handleNavigatePage} />

        <FloatingAudioControl />
        <ComfortSettingsControl />

        <VoiceCallModal
          isOpen={voiceModalOpen}
          onClose={() => setVoiceModalOpen(false)}
          onProceedToVoiceRequest={handleProceedToVoiceRequest}
        />
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <ComfortProvider>
      <UnheardAppContent />
    </ComfortProvider>
  );
}
