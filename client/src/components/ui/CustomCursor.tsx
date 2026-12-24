import React, { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';

type CursorMode = 'default' | 'button' | 'book' | 'view';

function resolveCursorMode(target: EventTarget | null): CursorMode {
  if (!(target instanceof Element)) return 'default';
  const el = target.closest('[data-cursor]');
  const attr = el?.getAttribute('data-cursor');
  if (attr === 'book' || attr === 'button' || attr === 'view') {
    return attr;
  }
  return 'default';
}

export function CustomCursor() {
  const [isEnabled, setIsEnabled] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [mode, setMode] = useState<CursorMode>('default');
  const [isPressed, setIsPressed] = useState(false);

  const lastModeRef = useRef<CursorMode>('default');
  const isVisibleRef = useRef(false);

  // Zero-re-render pointer tracking via Framer Motion MotionValues
  const pointerX = useMotionValue(-100);
  const pointerY = useMotionValue(-100);

  const springConfig = { stiffness: 420, damping: 32, mass: 0.5 };
  const ringX = useSpring(pointerX, springConfig);
  const ringY = useSpring(pointerY, springConfig);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;

    const coarseQuery = window.matchMedia('(pointer: coarse)');
    const fineQuery = window.matchMedia('(pointer: fine)');
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const evaluate = () => {
      const active = fineQuery.matches && !coarseQuery.matches && !reducedMotionQuery.matches;
      setIsEnabled(active);
      document.body.classList.toggle('custom-cursor-enabled', active);
    };

    evaluate();

    coarseQuery.addEventListener('change', evaluate);
    fineQuery.addEventListener('change', evaluate);
    reducedMotionQuery.addEventListener('change', evaluate);

    return () => {
      coarseQuery.removeEventListener('change', evaluate);
      fineQuery.removeEventListener('change', evaluate);
      reducedMotionQuery.removeEventListener('change', evaluate);
      document.body.classList.remove('custom-cursor-enabled');
    };
  }, []);

  useEffect(() => {
    if (!isEnabled) return;

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      pointerX.set(e.clientX);
      pointerY.set(e.clientY);

      if (!isVisibleRef.current) {
        isVisibleRef.current = true;
        setIsVisible(true);
      }

      const nextMode = resolveCursorMode(e.target);
      if (nextMode !== lastModeRef.current) {
        lastModeRef.current = nextMode;
        setMode(nextMode);
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      setIsPressed(true);
    };

    const handlePointerUp = () => {
      setIsPressed(false);
    };

    const handleMouseLeave = () => {
      isVisibleRef.current = false;
      setIsVisible(false);
      setIsPressed(false);
    };

    const handleMouseEnter = () => {
      isVisibleRef.current = true;
      setIsVisible(true);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true });
    window.addEventListener('pointercancel', handlePointerUp, { passive: true });
    document.documentElement.addEventListener('mouseleave', handleMouseLeave);
    document.documentElement.addEventListener('mouseenter', handleMouseEnter);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      document.documentElement.removeEventListener('mouseleave', handleMouseLeave);
      document.documentElement.removeEventListener('mouseenter', handleMouseEnter);
    };
  }, [isEnabled, pointerX, pointerY]);

  if (!isEnabled) return null;

  const ringSize =
    mode === 'book' ? 68 : mode === 'view' ? 56 : mode === 'button' ? 42 : 28;

  const ringBackground =
    mode === 'book'
      ? '#16181D'
      : mode === 'view'
      ? '#16181D'
      : mode === 'button'
      ? 'rgba(225, 50, 56, 0.16)'
      : 'transparent';

  const ringBorderColor =
    mode === 'book'
      ? '#1F8A5B'
      : mode === 'view'
      ? 'rgba(255, 255, 255, 0.28)'
      : mode === 'button'
      ? '#E13238'
      : 'rgba(255, 255, 255, 0.28)';

  const label = mode === 'book' ? 'BOOK' : mode === 'view' ? 'VIEW' : null;
  const pressScale = isPressed ? 0.85 : 1;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[9999] overflow-hidden select-none"
    >
      {/* Trailing Spring Ring / Contextual Pill */}
      <motion.div
        style={{ x: ringX, y: ringY }}
        className="fixed top-0 left-0 will-change-transform"
      >
        <motion.div
          animate={{
            width: ringSize,
            height: ringSize,
            opacity: isVisible ? 1 : 0,
            scale: pressScale,
            backgroundColor: ringBackground,
            borderColor: ringBorderColor,
          }}
          transition={{
            type: 'spring',
            stiffness: 420,
            damping: 30,
            mass: 0.45,
          }}
          className="flex items-center justify-center rounded-full border -translate-x-1/2 -translate-y-1/2 shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
          style={{
            borderWidth: 1,
            borderStyle: 'solid',
          }}
        >
          {label && (
            <motion.span
              key={label}
              initial={{ opacity: 0, scale: 0.75 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.14 }}
              className="font-mono text-[10px] font-bold tracking-[0.16em] uppercase text-[#F4F4F5] leading-none"
            >
              {label}
            </motion.span>
          )}
        </motion.div>
      </motion.div>

      {/* Instant Inner Solid Dot */}
      <motion.div
        style={{ x: pointerX, y: pointerY }}
        className="fixed top-0 left-0 will-change-transform"
      >
        <motion.div
          animate={{
            opacity: isVisible && !label ? 1 : 0,
            scale: isPressed ? 0.85 : mode === 'button' ? 0.7 : 1,
          }}
          transition={{ duration: 0.12 }}
          className="w-2 h-2 rounded-full bg-[#F4F4F5] -translate-x-1/2 -translate-y-1/2"
        />
      </motion.div>
    </div>
  );
}
