import { useRef, useState, KeyboardEvent } from 'react';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useComfort } from '../context/ComfortContext';
import { FAQ_ITEMS } from '../data/content';

export function FaqSection() {
  const osReducedMotion = useReducedMotion();
  const { settings } = useComfort();
  const motionPaused = Boolean(osReducedMotion || settings.reduceMotion || settings.simplifiedMode);

  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0]?.id ?? null);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const toggleItem = (id: string) => {
    setOpenId((current) => (current === id ? null : id));
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLButtonElement>) => {
    const count = FAQ_ITEMS.length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      buttonRefs.current[(index + 1) % count]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      buttonRefs.current[(index - 1 + count) % count]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      buttonRefs.current[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      buttonRefs.current[count - 1]?.focus();
    }
  };

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="border-b border-[#E9D5FF]/12 bg-[#241044]/60 py-12 sm:py-16"
    >
      <motion.div
        initial={motionPaused ? false : { opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: motionPaused ? 0 : 0.44, ease: [0.16, 1, 0.3, 1] }}
        className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8"
      >
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium text-[#FF795C]">Frequently Asked Questions</p>
            <h2
              id="faq-heading"
              className="mt-1 font-display text-2xl font-medium tracking-tight text-[#FFF8FC] sm:text-3xl"
            >
              Quick answers before you reach out
            </h2>
          </div>
        </div>

        <div className="mt-6 divide-y divide-[#E9D5FF]/12 rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/90 px-5 shadow-[0_16px_46px_rgba(19,11,38,0.62)] sm:px-6">
          {FAQ_ITEMS.map((item, index) => {
            const isOpen = openId === item.id;
            const panelId = `${item.id}-panel`;
            const buttonId = `${item.id}-button`;

            return (
              <div key={item.id}>
                <h3>
                  <button
                    ref={(el) => {
                      buttonRefs.current[index] = el;
                    }}
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => toggleItem(item.id)}
                    onKeyDown={(e) => handleKeyDown(index, e)}
                    className="flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-4 py-4 text-left transition-colors hover:text-[#FFC66D]"
                  >
                    <span className="font-display text-base font-medium text-[#FFF8FC] sm:text-lg">
                      {item.question}
                    </span>
                    <motion.span
                      animate={{ rotate: isOpen ? 180 : 0 }}
                      transition={{ duration: motionPaused ? 0 : 0.24, ease: [0.16, 1, 0.3, 1] }}
                      className="shrink-0"
                    >
                      <ChevronDown className="h-5 w-5 text-[#F044A7]" aria-hidden="true" />
                    </motion.span>
                  </button>
                </h3>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      id={panelId}
                      role="region"
                      aria-labelledby={buttonId}
                      initial={motionPaused ? false : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={motionPaused ? undefined : { height: 0, opacity: 0 }}
                      transition={{ duration: motionPaused ? 0 : 0.28, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="pb-4 pr-6 text-sm leading-relaxed text-[#E9D5FF]">
                        {item.answer}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </motion.div>
    </section>
  );
}
