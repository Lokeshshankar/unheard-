import { ReactNode, useRef } from 'react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react';
import { useComfort } from '../context/ComfortContext';

interface MotionCardProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  tiltStrength?: number;
}

export function MotionCard({
  children,
  className = '',
  delay = 0,
  tiltStrength = 2.4,
}: MotionCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const osReducedMotion = useReducedMotion();
  const { settings } = useComfort();
  const motionPaused = Boolean(osReducedMotion || settings.reduceMotion || settings.simplifiedMode);

  const mouseX = useMotionValue(50);
  const mouseY = useMotionValue(50);
  const rotX = useMotionValue(0);
  const rotY = useMotionValue(0);

  const springRotX = useSpring(rotX, { stiffness: 240, damping: 22 });
  const springRotY = useSpring(rotY, { stiffness: 240, damping: 22 });

  const sheenBackground = useMotionTemplate`radial-gradient(280px circle at ${mouseX}% ${mouseY}%, rgba(240, 68, 167, 0.16), rgba(255, 121, 92, 0.1) 45%, transparent 72%)`;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (motionPaused || e.pointerType === 'touch') return;
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;

    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    mouseX.set(px);
    mouseY.set(py);

    const nx = (px - 50) / 50;
    const ny = (py - 50) / 50;
    rotY.set(nx * tiltStrength);
    rotX.set(-ny * tiltStrength);
  };

  const handlePointerLeave = () => {
    rotX.set(0);
    rotY.set(0);
  };

  return (
    <motion.div
      ref={cardRef}
      initial={motionPaused ? false : { opacity: 0, y: 16, scale: 0.99 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{
        duration: motionPaused ? 0 : 0.44,
        delay: motionPaused ? 0 : Math.min(delay, 0.16),
        ease: [0.16, 1, 0.3, 1],
      }}
      whileHover={motionPaused ? undefined : { y: -4 }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={
        motionPaused
          ? undefined
          : {
              rotateX: springRotX,
              rotateY: springRotY,
              transformPerspective: 900,
            }
      }
      className={`group relative overflow-hidden ${className}`}
    >
      {!motionPaused && (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{ background: sheenBackground }}
        />
      )}
      <div className="relative z-10 flex h-full flex-col justify-between">{children}</div>
    </motion.div>
  );
}
