import { motion, useReducedMotion } from 'motion/react';
import { siteConfig } from '../config/siteConfig';
import { useComfort } from '../context/ComfortContext';
import { OUR_PROMISE_ITEMS } from '../data/content';
import { ImageWithFallback } from './ImageWithFallback';
import { ListeningWave } from './ListeningWave';
import { MotionCard } from './MotionCard';

export function AboutSection() {
  const osReducedMotion = useReducedMotion();
  const { settings } = useComfort();
  const motionPaused = Boolean(osReducedMotion || settings.reduceMotion || settings.simplifiedMode);

  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="border-b border-[#E9D5FF]/12 bg-[#130B26]/74 py-12 sm:py-16"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-stretch gap-7 sm:gap-9 lg:grid-cols-12 lg:gap-12">
          {/* Editorial Visual */}
          <motion.div
            initial={motionPaused ? false : { opacity: 0, y: 18, scale: 0.98 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: motionPaused ? 0 : 0.48, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5"
          >
            <figure className="flex h-full flex-col overflow-hidden rounded-3xl border border-[#E9D5FF]/15 bg-[#241044]/90 p-2 shadow-[0_18px_48px_rgba(19,11,38,0.62)] sm:rounded-2xl sm:p-2.5">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl sm:aspect-[4/3] sm:rounded-xl lg:h-full lg:aspect-auto lg:min-h-[280px]">
                <ImageWithFallback
                  src={siteConfig.aboutMedia.fallbackJpg}
                  webpSrcSet={siteConfig.aboutMedia.webpSrcSet}
                  alt="Two simple wooden chairs facing soft twilight light by a frosted window in a calm room, symbolizing unhurried human listening without judgment"
                  fallbackTitle="Two chairs, quiet light"
                  fallbackSubtitle="Created so nobody has to carry heavy thoughts in silence."
                  loading="lazy"
                  width={1200}
                  height={896}
                  className={`h-full w-full object-cover brightness-90 contrast-105 ${
                    motionPaused ? '' : 'transition-transform duration-700 ease-out hover:scale-[1.03]'
                  }`}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#130B26]/60 via-transparent to-transparent"
                />
              </div>
              <figcaption className="px-2 pt-2.5 pb-1 text-xs text-[#E9D5FF]/85">
                A quiet space built around presence rather than performance.
              </figcaption>
            </figure>
          </motion.div>

          {/* Story Column */}
          <motion.div
            initial={motionPaused ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{
              duration: motionPaused ? 0 : 0.48,
              delay: motionPaused ? 0 : 0.06,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="flex flex-col justify-center lg:col-span-7"
          >
            <p className="text-xs font-medium tracking-wide text-[#F044A7] sm:text-sm">
              Why UNHEARD Exists
            </p>
            <h2
              id="about-heading"
              className="mt-1.5 font-display text-2xl font-medium tracking-tight text-[#FFF8FC] sm:text-3xl"
            >
              Built for moments when you just want someone to listen
            </h2>

            <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#E9D5FF] sm:text-base">
              <p>
                Sometimes you stay silent because you do not want to worry family or be handed
                a checklist of fixes. UNHEARD is built so calm emotional listening never
                requires creating an account, paying a subscription, or fitting a clinical label.
              </p>
              <p>
                While our optional AI Companion is available anytime for open-ended conversation,
                every message you send through Request a Conversation goes directly to a real human
                listener—not an automated queue. UNHEARD is supportive listening rather than therapy
                or emergency crisis care, and scheduled human requests remain unconfirmed until a
                personal reply arrives.
              </p>
            </div>

            <ListeningWave variant="ribbon" className="mt-5" />
          </motion.div>
        </div>

        {/* Our Promise Cards */}
        <div
          id="our-promise"
          aria-labelledby="promise-heading"
          className="mt-10 border-t border-[#E9D5FF]/12 pt-8 sm:mt-12 sm:pt-10"
        >
          <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
            <h3
              id="promise-heading"
              className="font-display text-lg font-medium text-[#FFF8FC] sm:text-xl"
            >
              Our Promise — clear boundaries so you know what to expect
            </h3>
          </div>

          <ul className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            {OUR_PROMISE_ITEMS.map((item, idx) => (
              <li key={item.number} className="flex">
                <MotionCard
                  delay={idx * 0.06}
                  className="flex w-full flex-col justify-start rounded-2xl border border-[#E9D5FF]/15 bg-[#241044]/88 p-4 shadow-[0_12px_34px_rgba(19,11,38,0.58)] transition-colors duration-300 hover:border-[#FF795C]/45"
                >
                  <div className="flex items-baseline gap-2.5 sm:block">
                    <span className="font-display text-sm font-semibold text-[#FFC66D] tabular-nums">
                      {item.number}
                    </span>
                    <h4 className="font-display text-base font-medium text-[#FFF8FC] sm:mt-1.5">
                      {item.title}
                    </h4>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#E9D5FF] sm:text-sm">
                    {item.detail}
                  </p>
                </MotionCard>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
