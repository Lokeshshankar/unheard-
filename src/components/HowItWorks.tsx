import { motion, useReducedMotion } from 'motion/react';
import { useComfort } from '../context/ComfortContext';
import { HOW_IT_WORKS_STEPS } from '../data/content';
import { MotionCard } from './MotionCard';

export function HowItWorks() {
  const osReducedMotion = useReducedMotion();
  const { settings } = useComfort();
  const motionPaused = Boolean(osReducedMotion || settings.reduceMotion || settings.simplifiedMode);

  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="border-b border-[#E9D5FF]/12 bg-[#130B26]/68 py-12 sm:py-16"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={motionPaused ? false : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: motionPaused ? 0 : 0.44, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"
        >
          <div>
            <p className="text-xs font-medium tracking-wide text-[#F044A7] sm:text-sm">
              Simple Journey
            </p>
            <h2
              id="how-it-works-heading"
              className="mt-1 font-display text-2xl font-medium tracking-tight text-[#FFF8FC] sm:text-3xl"
            >
              Four calm steps — no sign-up required
            </h2>
          </div>
          <a
            href="#request-conversation"
            className="text-sm font-medium text-[#FFC66D] underline underline-offset-4 transition-colors hover:text-[#FFF8FC]"
          >
            Jump straight to the form
          </a>
        </motion.div>

        <ol className="mt-6 grid grid-cols-1 gap-3.5 sm:mt-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
          {HOW_IT_WORKS_STEPS.map((step, index) => (
            <li key={step.number} className="flex">
              <MotionCard
                delay={index * 0.08}
                className="flex w-full flex-col justify-between rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/88 p-5 shadow-[0_14px_38px_rgba(19,11,38,0.58)] transition-colors duration-300 hover:border-[#F044A7]/45"
              >
                <div>
                  <div className="flex items-center gap-3 sm:block">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#F044A7]/35 bg-[#130B26]/85 font-display text-sm font-semibold text-[#FFC66D] tabular-nums">
                      {step.number.replace('.', '')}
                    </span>
                    <h3 className="font-display text-base font-medium text-[#FFF8FC] sm:mt-3.5 sm:text-lg">
                      {step.title}
                    </h3>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[#E9D5FF]">{step.description}</p>
                </div>
                <p className="mt-4 border-t border-[#E9D5FF]/12 pt-2.5 text-xs font-medium text-[#FF795C]">
                  {step.note}
                </p>
              </MotionCard>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
