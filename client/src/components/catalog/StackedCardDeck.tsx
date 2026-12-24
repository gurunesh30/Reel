import React, { useState, useRef, useEffect } from 'react';
import {
  motion,
  useMotionValue,
  useTransform,
  PanInfo,
} from 'framer-motion';
import { Star, Sparkles, MoveHorizontal, ArrowLeft, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { Movie } from '../../services/api';
import { cn } from '../../utils/cn';

export interface StackedCardDeckProps {
  movies: Movie[];
  currentIndex: number;
  onSelectMovie: (movie: Movie) => void;
  onNavigateToIndex: (index: number) => void;
  onNext: () => void;
  onPrev: () => void;
  className?: string;
}

const VISIBLE_CARDS = 4;

interface TopInteractiveCardProps {
  movie: Movie;
  onSelectMovie: (movie: Movie) => void;
  onNext: () => void;
  onPrev: () => void;
}

function TopInteractiveCard({
  movie,
  onSelectMovie,
  onNext,
  onPrev,
}: TopInteractiveCardProps) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-260, 260], [-18, 18]);
  const opacity = useTransform(x, [-280, -160, 0, 160, 280], [0.4, 0.95, 1, 0.95, 0.4]);
  const nextBadgeOpacity = useTransform(x, [-40, -100], [0, 1]);
  const prevBadgeOpacity = useTransform(x, [40, 100], [0, 1]);
  const [isDragging, setIsDragging] = useState(false);
  const [pinchScale, setPinchScale] = useState(1);
  const cardRef = useRef<HTMLDivElement>(null);

  // Dual-touch Pinch-to-zoom gesture listener
  useEffect(() => {
    const cardEl = cardRef.current;
    if (!cardEl) return;

    let initialDistance = 0;
    let initialScale = 1;

    const getDistance = (touch1: Touch, touch2: Touch) => {
      const dx = touch1.clientX - touch2.clientX;
      const dy = touch1.clientY - touch2.clientY;
      return Math.sqrt(dx * dx + dy * dy);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        initialDistance = getDistance(e.touches[0], e.touches[1]);
        initialScale = pinchScale;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && initialDistance > 0) {
        const currentDistance = getDistance(e.touches[0], e.touches[1]);
        const scaleFactor = currentDistance / initialDistance;
        const newScale = Math.min(Math.max(initialScale * scaleFactor, 0.8), 1.25);
        setPinchScale(newScale);
      }
    };

    const handleTouchEnd = () => {
      setPinchScale(1);
      initialDistance = 0;
    };

    cardEl.addEventListener('touchstart', handleTouchStart, { passive: true });
    cardEl.addEventListener('touchmove', handleTouchMove, { passive: true });
    cardEl.addEventListener('touchend', handleTouchEnd, { passive: true });
    cardEl.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      cardEl.removeEventListener('touchstart', handleTouchStart);
      cardEl.removeEventListener('touchmove', handleTouchMove);
      cardEl.removeEventListener('touchend', handleTouchEnd);
      cardEl.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [pinchScale]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    setIsDragging(false);
    const swipeThreshold = 65;
    const velocityThreshold = 250;

    if (info.offset.x < -swipeThreshold || info.velocity.x < -velocityThreshold) {
      onNext();
    } else if (info.offset.x > swipeThreshold || info.velocity.x > velocityThreshold) {
      onPrev();
    }
  };

  return (
    <motion.div
      ref={cardRef}
      data-cursor="book"
      style={{
        x,
        rotate,
        opacity,
        scale: pinchScale,
        zIndex: 40,
        transformOrigin: 'bottom center',
      }}
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.78}
      onDragStart={() => setIsDragging(true)}
      onDragEnd={handleDragEnd}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.98 }}
      onClick={() => {
        if (!isDragging) {
          onSelectMovie(movie);
        }
      }}
      className={cn(
        'absolute inset-0 rounded-3xl overflow-hidden cursor-grab active:cursor-grabbing select-none bg-[#16181D]',
        'shadow-[0_20px_50px_rgba(0,0,0,0.65)]',
        'border-[1.5px] border-[#1F8A5B]'
      )}
    >
      {/* Movie Poster Image */}
      <img
        src={movie.posterUrl}
        alt={movie.title}
        draggable={false}
        className="w-full h-full object-cover object-center select-none pointer-events-none"
      />

      {/* Dark gradient scrim for crisp bottom metadata legibility */}
      <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#0E0F12] via-[#0E0F12]/70 to-transparent pointer-events-none" />
      <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#0E0F12]/65 to-transparent pointer-events-none" />

      {/* Dynamic Drag Direction Badges */}
      <motion.div
        style={{ opacity: nextBadgeOpacity }}
        className="absolute top-1/2 right-4 -translate-y-1/2 pointer-events-none px-3 py-1.5 rounded-xl bg-[#16181D]/95 border border-[#1F8A5B] text-[#F4F4F5] font-mono font-bold text-[11px] tracking-wider shadow-xl flex items-center gap-1.5"
      >
        <span>NEXT</span>
        <ArrowRight className="w-3.5 h-3.5 text-[#34D399]" />
      </motion.div>

      <motion.div
        style={{ opacity: prevBadgeOpacity }}
        className="absolute top-1/2 left-4 -translate-y-1/2 pointer-events-none px-3 py-1.5 rounded-xl bg-[#16181D]/95 border border-[#1F8A5B] text-[#F4F4F5] font-mono font-bold text-[11px] tracking-wider shadow-xl flex items-center gap-1.5"
      >
        <ArrowLeft className="w-3.5 h-3.5 text-[#34D399]" />
        <span>PREV</span>
      </motion.div>

      {/* Strictly ONE certification pill and ONE rating badge on the active card */}
      <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between pointer-events-none">
        <span className="px-2.5 py-1 rounded-lg bg-[#0E0F12]/80 backdrop-blur-sm text-[10px] font-mono font-bold uppercase tracking-wider text-[#F4F4F5] border border-white/[0.12]">
          {movie.rating}
        </span>

        <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F5A524] text-[#0E0F12] font-bold text-[11px] tabular-nums shadow-md">
          <Star className="w-3 h-3 fill-[#0E0F12] text-[#0E0F12]" />
          <span>{movie.imdbRating}</span>
        </div>
      </div>

      {/* Card Footer Content */}
      <div className="absolute bottom-4 left-4 right-4 pointer-events-none space-y-1.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          {movie.formats.slice(0, 2).map((fmt) => (
            <span
              key={fmt}
              className="px-2 py-0.5 rounded bg-[#16181D]/90 border border-[#1F8A5B]/50 text-[10px] font-semibold text-[#34D399] whitespace-nowrap"
            >
              {fmt}
            </span>
          ))}
          {movie.formats.length > 2 && (
            <span className="px-1.5 py-0.5 rounded bg-[#16181D]/90 border border-white/[0.1] text-[10px] font-mono font-semibold text-[#A1A1AA] tabular-nums">
              +{movie.formats.length - 2}
            </span>
          )}
          <span className="text-[11px] text-[#A1A1AA] font-medium tabular-nums">
            {movie.durationMinutes}m
          </span>
        </div>

        <h3 className="text-xl font-black text-[#F4F4F5] line-clamp-1">
          {movie.title}
        </h3>

        <p className="text-[11px] text-[#A1A1AA] line-clamp-1">
          {movie.genre.join(', ')}
        </p>

        <div className="pt-2 flex items-center justify-between text-[11px] font-bold text-[#34D399]">
          <span className="flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5" /> Click to Book
          </span>
          <span className="text-[#F4F4F5]/90">Details →</span>
        </div>
      </div>
    </motion.div>
  );
}

export function StackedCardDeck({
  movies,
  currentIndex,
  onSelectMovie,
  onNavigateToIndex,
  onNext,
  onPrev,
  className,
}: StackedCardDeckProps) {
  if (!movies || movies.length === 0) return null;

  const stackItems = Array.from({ length: Math.min(VISIBLE_CARDS, movies.length) }).map(
    (_, offset) => {
      const movieIndex = (currentIndex + offset) % movies.length;
      return {
        movie: movies[movieIndex],
        offset,
        index: movieIndex,
      };
    }
  );

  return (
    <div
      className={cn(
        'relative flex flex-col items-center justify-center w-full max-w-[340px] sm:max-w-[380px] select-none perspective-[1200px]',
        className
      )}
    >
      {/* Deck wrapper sized to the active card so stepper aligns flush right */}
      <div className="w-[280px] sm:w-[320px] flex flex-col">
        {/* Right-aligned clickable prev/next stepper */}
        <div className="flex items-center justify-end mb-3">
          <div className="inline-flex items-center gap-1 rounded-full bg-[#16181D] border border-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] p-1">
            <button
              type="button"
              data-cursor="button"
              onClick={onPrev}
              aria-label="Previous card"
              className="p-1 rounded-full text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-white/[0.06] transition-colors active:scale-[0.95] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-mono text-[10px] font-semibold tracking-wider uppercase text-[#A1A1AA] tabular-nums whitespace-nowrap">
              Card Deck • <span className="text-[#F4F4F5]">{currentIndex + 1}</span> of {movies.length}
            </span>
            <button
              type="button"
              data-cursor="button"
              onClick={onNext}
              aria-label="Next card"
              className="p-1 rounded-full text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-white/[0.06] transition-colors active:scale-[0.95] cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Layered Underlying Cards Stack Container */}
        <div className="relative w-full h-[430px]">
          {stackItems.map(({ movie, offset, index }) => {
            const isTop = offset === 0;

            if (isTop) {
              return (
                <TopInteractiveCard
                  key={movie.id}
                  movie={movie}
                  onSelectMovie={onSelectMovie}
                  onNext={onNext}
                  onPrev={onPrev}
                />
              );
            }

            // Stacking geometry for underlying cards
            const translateY = offset * 18;
            const scale = 1 - offset * 0.055;
            const zIndex = 30 - offset * 5;
            const rotation = (offset % 2 === 1 ? -3 : 3) * offset;
            const opacity = Math.max(0.38, 1 - offset * 0.2);

            return (
              <motion.div
                key={movie.id}
                layout
                initial={{ opacity: 0, scale: 0.9, y: 30 }}
                animate={{
                  opacity,
                  scale,
                  y: translateY,
                  rotateZ: rotation,
                  zIndex,
                }}
                exit={{ opacity: 0, scale: 0.85, y: -40 }}
                transition={{
                  type: 'spring',
                  stiffness: 280,
                  damping: 26,
                }}
                style={{
                  zIndex,
                  transformOrigin: 'bottom center',
                }}
                onClick={() => onNavigateToIndex(index)}
                data-cursor="view"
                className={cn(
                  'absolute inset-0 rounded-3xl overflow-hidden cursor-pointer transition-colors duration-200',
                  'shadow-[0_16px_32px_rgba(0,0,0,0.55)] border border-white/[0.08] hover:border-white/[0.2] bg-[#16181D]'
                )}
              >
                {/* Movie Poster Image */}
                <img
                  src={movie.posterUrl}
                  alt={movie.title}
                  draggable={false}
                  className="w-full h-full object-cover object-center select-none pointer-events-none"
                />

                {/* Subtle dark bottom scrim — no duplicate top-corner rating pills */}
                <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#0E0F12]/90 via-[#0E0F12]/40 to-transparent pointer-events-none" />

                {/* Card Footer Content */}
                <div className="absolute bottom-4 left-4 right-4 pointer-events-none space-y-1">
                  <h3 className="text-lg font-black text-[#F4F4F5] line-clamp-1">
                    {movie.title}
                  </h3>
                  <span className="text-[10px] text-[#A1A1AA] font-medium">
                    Click to bring to front
                  </span>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Subtle Interactive Gesture Hint */}
        <div className="mt-14 flex items-center justify-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#16181D] border border-white/[0.08] text-[11px] text-[#A1A1AA]">
            <MoveHorizontal className="w-3.5 h-3.5 text-[#34D399]" />
            <span>Drag or swipe card • Pinch to zoom</span>
          </div>
        </div>
      </div>
    </div>
  );
}
