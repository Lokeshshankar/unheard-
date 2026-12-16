import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Waves } from 'lucide-react';
import { motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import { useComfort } from '../context/ComfortContext';

interface ChapterItem {
  id: string;
  num: string;
  label: string;
}

const CHAPTERS: ChapterItem[] = [
  { id: 'top', num: '00', label: 'Universe' },
  { id: 'ai-companion', num: '01', label: 'AI Voice' },
  { id: 'emotional-entry', num: '02', label: 'Check-In' },
  { id: 'let-it-out-space', num: '03', label: 'Let It Out' },
  { id: 'quiet-moment', num: '04', label: 'Quiet Moment' },
  { id: 'story-let-it-out', num: '05', label: 'Story' },
  { id: 'story-someone-listening', num: '06', label: 'Listening' },
  { id: 'request-conversation', num: '07', label: 'Scheduler' },
  { id: 'wall-of-kindness', num: '08', label: 'Kindness' },
  { id: 'constellation-of-hope', num: '09', label: 'Constellation' },
];

export function ScrollChapterRail({ onJump }: { onJump: (sectionId: string) => void }) {
  const [activeId, setActiveId] = useState<string>('top');
  const osReducedMotion = useReducedMotion();
  const { settings } = useComfort();
  const motionPaused = Boolean(osReducedMotion || settings.reduceMotion || settings.simplifiedMode);

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 160,
    damping: 26,
    restDelta: 0.001,
  });

  useEffect(() => {
    const updateActive = () => {
      const markerY = window.innerHeight * 0.4;
      let current = CHAPTERS[0].id;
      for (const ch of CHAPTERS) {
        const el = document.getElementById(ch.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= markerY) {
          current = ch.id;
        }
      }
      setActiveId(current);
    };

    updateActive();
    window.addEventListener('scroll', updateActive, { passive: true });
    return () => window.removeEventListener('scroll', updateActive);
  }, []);

  const activeIdx = Math.max(
    0,
    CHAPTERS.findIndex((chapter) => chapter.id === activeId)
  );

  const jumpWithPulse = (sectionId: string, idx: number) => {
    onJump(sectionId);
    window.dispatchEvent(
      new CustomEvent('unheard:live-pulse', {
        detail: {
          x: idx % 2 === 0 ? -0.55 : 0.55,
          y: 0.2 - idx * 0.1,
          strength: 1.0,
        },
      })
    );
  };

  return (
    <aside
      aria-label="Page sections navigation"
      className="pointer-events-none fixed top-1/2 right-4 z-30 hidden -translate-y-1/2 flex-col items-end gap-3.5 min-[1480px]:flex"
    >
      <div className="pointer-events-auto relative flex flex-col items-end gap-2.5 pr-3">
        <div
          aria-hidden="true"
          className="absolute top-1.5 right-0 bottom-1.5 w-[1.5px] overflow-hidden bg-[#E9D5FF]/15"
        >
          <motion.div
            className="h-full w-full origin-top bg-gradient-to-b from-[#8B5CF6] via-[#F044A7] to-[#FFC66D]"
            style={{ scaleY: motionPaused ? scrollYProgress : smoothProgress }}
          />
        </div>

        {CHAPTERS.map((chapter, idx) => {
          const isActive = activeId === chapter.id;
          return (
            <button
              key={chapter.id}
              type="button"
              onClick={() => jumpWithPulse(chapter.id, idx)}
              aria-current={isActive ? 'location' : undefined}
              className="group relative flex min-h-[28px] cursor-pointer items-center gap-2 py-0.5 text-right focus-visible:outline-2"
            >
              <motion.span
                animate={
                  motionPaused
                    ? undefined
                    : {
                        opacity: isActive ? 1 : 0.72,
                        x: isActive ? -2 : 0,
                      }
                }
                transition={{ duration: 0.22 }}
                className={`text-[11px] font-medium tracking-wide whitespace-nowrap transition-colors group-hover:opacity-100 ${
                  isActive ? 'text-[#FFF8FC]' : 'text-[#E9D5FF]/80'
                }`}
              >
                <span className="mr-1 tabular-nums text-[#F044A7]">{chapter.num}</span>
                {chapter.label}
              </motion.span>
              <motion.span
                aria-hidden="true"
                animate={
                  motionPaused
                    ? undefined
                    : {
                        width: isActive ? 16 : 8,
                        opacity: isActive ? 1 : 0.55,
                      }
                }
                transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                className={`h-[1.5px] rounded-full ${
                  isActive ? 'w-4 bg-[#FFC66D]' : 'w-2 bg-[#8B5CF6]'
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Step & wave buttons */}
      <div className="pointer-events-auto flex items-center gap-1 pr-2">
        <button
          type="button"
          onClick={() => {
            const prevIdx = Math.max(0, activeIdx - 1);
            jumpWithPulse(CHAPTERS[prevIdx].id, prevIdx);
          }}
          disabled={activeIdx === 0}
          aria-label="Previous section"
          title="Previous section"
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E9D5FF]/15 bg-[#241044]/90 text-[#FFF8FC] transition-colors hover:border-[#F044A7]/60 hover:text-[#FFC66D] disabled:cursor-default disabled:opacity-40"
        >
          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => {
            window.dispatchEvent(
              new CustomEvent('unheard:live-pulse', {
                detail: { x: 0, y: 0.1, strength: 1.2 },
              })
            );
          }}
          aria-label="Send wave ripple"
          title="Send wave ripple"
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E9D5FF]/15 bg-[#241044]/90 text-[#FF795C] transition-colors hover:border-[#F044A7]/60 hover:bg-[#F044A7]/15 hover:text-[#FFC66D]"
        >
          <Waves className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => {
            const nextIdx = Math.min(CHAPTERS.length - 1, activeIdx + 1);
            jumpWithPulse(CHAPTERS[nextIdx].id, nextIdx);
          }}
          disabled={activeIdx === CHAPTERS.length - 1}
          aria-label="Next section"
          title="Next section"
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E9D5FF]/15 bg-[#241044]/90 text-[#FFF8FC] transition-colors hover:border-[#F044A7]/60 hover:text-[#FFC66D] disabled:cursor-default disabled:opacity-40"
        >
          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
