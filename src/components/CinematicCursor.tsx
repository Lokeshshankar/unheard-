import { useEffect, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { useComfort } from '../context/ComfortContext';

export function CinematicCursor() {
  const prefersReducedMotion = useReducedMotion();
  const { settings } = useComfort();
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [interactiveHover, setInteractiveHover] = useState(false);

  const cursorX = useMotionValue(-100);
  const cursorY = useMotionValue(-100);

  const ringX = useSpring(cursorX, { stiffness: 320, damping: 28, mass: 0.45 });
  const ringY = useSpring(cursorY, { stiffness: 320, damping: 28, mass: 0.45 });

  const cursorDisabled = Boolean(
    prefersReducedMotion || settings.reduceMotion || settings.simplifiedMode || settings.disableParticles
  );

  useEffect(() => {
    if (cursorDisabled || typeof window === 'undefined') {
      setEnabled(false);
      return;
    }
    const finePointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (!finePointerQuery.matches) return;

    setEnabled(true);

    const handleMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      cursorX.set(e.clientX);
      cursorY.set(e.clientY);
      if (!visible) setVisible(true);

      const target = e.target as HTMLElement | null;
      const isInteractive = Boolean(
        target?.closest('a, button, input, textarea, select, [role="button"], label')
      );
      setInteractiveHover(isInteractive);
    };

    const handleLeave = () => setVisible(false);

    window.addEventListener('pointermove', handleMove, { passive: true });
    document.addEventListener('mouseleave', handleLeave);

    return () => {
      window.removeEventListener('pointermove', handleMove);
      document.removeEventListener('mouseleave', handleLeave);
    };
  }, [cursorDisabled, cursorX, cursorY, visible]);

  if (!enabled || cursorDisabled) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 hidden overflow-hidden md:block"
    >
      <motion.div
        style={{
          x: ringX,
          y: ringY,
          opacity: visible ? 1 : 0,
        }}
        animate={{
          scale: interactiveHover ? 1.45 : 1,
        }}
        transition={{ duration: 0.18 }}
        className="fixed -top-5 -left-5 h-10 w-10 rounded-full border border-[#F044A7]/60 bg-[radial-gradient(circle,rgba(240,68,167,0.24),rgba(255,121,92,0.1)_60%,transparent_75%)]"
      />
      <motion.div
        style={{
          x: cursorX,
          y: cursorY,
          opacity: visible ? 1 : 0,
        }}
        className="fixed -top-1 -left-1 h-2 w-2 rounded-full bg-[#FFC66D] shadow-[0_0_12px_rgba(255,198,109,0.9)]"
      />
    </div>
  );
}
