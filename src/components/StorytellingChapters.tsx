import { useCallback } from 'react';
import { ArrowDown } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useComfort } from '../context/ComfortContext';
import { SceneFactoryContext, ViewportThreeCanvas } from './ViewportThreeCanvas';
import { createConnectionFormsScene } from '../three/connectionFormsScene';

interface StorytellingChaptersProps {
  onRequestClick: () => void;
}

interface StorySection {
  id: string;
  num: string;
  label: string;
  heading: string;
  body: string;
  align: 'left' | 'right' | 'center';
}

const STORY_SECTIONS: StorySection[] = [
  {
    id: 'story-let-it-out',
    num: '01',
    label: 'Let it out',
    heading: 'Let it out.',
    body: "You don't always need answers. Sometimes you just need someone who listens.",
    align: 'left',
  },
  {
    id: 'story-not-alone',
    num: '02',
    label: 'You are not alone',
    heading: 'You are not alone.',
    body: 'Every person carries something invisible. A conversation can make the weight feel lighter.',
    align: 'right',
  },
  {
    id: 'story-someone-listening',
    num: '03',
    label: 'Someone is listening',
    heading: 'Someone is listening.',
    body: 'One voice. Another human. UNHEARD creates an opportunity for genuine human-to-human listening.',
    align: 'center',
  },
  {
    id: 'story-no-judgment',
    num: '04',
    label: 'A space without judgment',
    heading: 'Speak freely. Be heard.',
    body: 'No judgment. No pressure. No need to pretend everything is okay.',
    align: 'left',
  },
];

export function StorytellingChapters({ onRequestClick }: StorytellingChaptersProps) {
  const osReducedMotion = useReducedMotion();
  const { settings } = useComfort();
  const motionPaused = Boolean(osReducedMotion || settings.reduceMotion || settings.simplifiedMode);

  const handleCreateConnectionScene = useCallback(
    (ctx: SceneFactoryContext) => createConnectionFormsScene(ctx.renderer, ctx),
    []
  );

  return (
    <div aria-label="UNHEARD story chapters" className="relative">
      {STORY_SECTIONS.map((chapter) => {
        const alignmentClass =
          chapter.align === 'right'
            ? 'lg:ml-auto lg:max-w-lg'
            : chapter.align === 'center'
              ? 'mx-auto max-w-2xl text-center'
              : 'lg:mr-auto lg:max-w-lg';

        return (
          <section
            key={chapter.id}
            id={chapter.id}
            aria-labelledby={`${chapter.id}-heading`}
            className="flex min-h-[56vh] items-center border-b border-[#E9D5FF]/10 py-16 sm:min-h-[66vh] sm:py-24"
          >
            <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
              <motion.div
                initial={motionPaused ? false : { opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: motionPaused ? 0 : 0.56, ease: [0.16, 1, 0.3, 1] }}
                className={`rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/84 p-6 shadow-[0_20px_58px_rgba(19,11,38,0.6)] sm:p-9 ${alignmentClass}`}
              >
                <p className="text-xs font-medium tracking-wide text-[#FFC66D] sm:text-sm">
                  <span className="tabular-nums text-[#F044A7]">{chapter.num}</span>
                  <span aria-hidden="true" className="mx-2 text-[#E9D5FF]/35">
                    ·
                  </span>
                  {chapter.label}
                </p>

                <h2
                  id={`${chapter.id}-heading`}
                  className="mt-2 font-display text-3xl font-medium tracking-tight text-balance text-[#FFF8FC] sm:text-5xl"
                >
                  {chapter.heading}
                </h2>

                <p className="mt-3.5 text-base leading-relaxed text-[#E9D5FF] sm:text-lg">
                  {chapter.body}
                </p>
              </motion.div>
            </div>
          </section>
        );
      })}

      {/* Section 05 – Start Your Conversation with 3D Twin Connecting Forms */}
      <section
        id="story-start"
        aria-labelledby="story-start-heading"
        className="flex min-h-[58vh] items-center border-b border-[#E9D5FF]/12 py-16 sm:min-h-[64vh] sm:py-24"
      >
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={motionPaused ? false : { opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: motionPaused ? 0 : 0.56, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-[#F044A7]/30 bg-[#241044]/88 text-center shadow-[0_24px_70px_rgba(240,68,167,0.16)]"
          >
            <ViewportThreeCanvas
              createScene={handleCreateConnectionScene}
              interactive
              ariaLabel="Two glowing abstract translucent glass energy forms floating toward one another and connecting via flowing cosmic aurora light ribbons."
              className="h-[200px] w-full border-b border-[#E9D5FF]/12 sm:h-[250px]"
            />

            <div className="p-6 sm:p-10">
              <p className="text-xs font-medium tracking-wide text-[#FFC66D] sm:text-sm">
                <span className="tabular-nums text-[#F044A7]">05</span>
                <span aria-hidden="true" className="mx-2 text-[#E9D5FF]/35">
                  ·
                </span>
                Start your conversation
              </p>
              <h2
                id="story-start-heading"
                className="mt-2 font-display text-3xl font-medium tracking-tight text-balance text-[#FFF8FC] sm:text-5xl"
              >
                Your voice deserves to be heard.
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#E9D5FF] sm:text-base">
                Two people, one honest conversation—no judgment, no scripts, and never any pressure.
              </p>
              <div className="mt-7 flex justify-center">
                <motion.button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(
                      new CustomEvent('unheard:live-pulse', {
                        detail: { x: 0, y: 0.1, strength: 1.2 },
                      })
                    );
                    onRequestClick();
                  }}
                  whileHover={motionPaused ? undefined : { y: -2, scale: 1.015 }}
                  whileTap={motionPaused ? undefined : { scale: 0.985 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  className="bg-aurora-cta inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl px-7 py-3 text-base font-semibold text-[#130B26] shadow-[0_0_30px_rgba(240,68,167,0.48)] transition-shadow hover:shadow-[0_0_40px_rgba(255,121,92,0.65)] whitespace-nowrap"
                >
                  Request a Conversation
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </motion.button>
              </div>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
