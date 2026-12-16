import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { siteConfig } from '../config/siteConfig';
import { useComfort } from '../context/ComfortContext';

interface CosmicLoaderOverlayProps {
  visible: boolean;
}

export function CosmicLoaderOverlay({ visible }: CosmicLoaderOverlayProps) {
  const prefersReducedMotion = useReducedMotion();
  const { settings } = useComfort();

  if (prefersReducedMotion || settings.reduceMotion || settings.simplifiedMode) return null;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="bg-universe-fallback pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center"
        >
          <div className="relative flex flex-col items-center">
            <motion.div
              initial={{ scale: 0.85, opacity: 0.4 }}
              animate={{ scale: 1.08, opacity: 1 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              className="relative flex h-20 w-20 items-center justify-center rounded-full border border-[#F044A7]/45 bg-[#241044]/75 shadow-[0_0_48px_rgba(240,68,167,0.35)]"
            >
              <motion.span
                initial={{ scale: 0.65, opacity: 0.85 }}
                animate={{ scale: 1.45, opacity: 0 }}
                transition={{ duration: 0.85, ease: 'easeOut' }}
                className="absolute inset-0 rounded-full border border-[#FFC66D]/55"
              />
              <span className="h-6 w-6 rounded-full bg-gradient-to-tr from-[#8B5CF6] via-[#F044A7] to-[#FFC66D] shadow-[0_0_24px_rgba(255,198,109,0.7)]" />
            </motion.div>

            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08 }}
              className="mt-4 font-display text-lg font-semibold tracking-wide text-[#FFF8FC]"
            >
              {siteConfig.brandName}
            </motion.p>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.8 }}
              transition={{ duration: 0.4, delay: 0.14 }}
              className="mt-1 text-xs text-[#E9D5FF]"
            >
              {siteConfig.tagline}
            </motion.p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
