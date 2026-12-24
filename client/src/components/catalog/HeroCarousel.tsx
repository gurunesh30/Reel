/**
 * Cinematic Hero Carousel Component
 * Displays featured movies with backdrops, poster art, format tags,
 * synopsis, auto-rotation with hover pause, and Crimson Red CTAs.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Ticket,
  Star,
  Clock,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { Movie } from '../../services/api';
import { cn } from '../../utils/cn';
import { StackedCardDeck } from './StackedCardDeck';

interface HeroCarouselProps {
  movies: Movie[];
  onSelectMovie: (movie: Movie) => void;
  onExploreCatalog: () => void;
}

export function HeroCarousel({
  movies,
  onSelectMovie,
  onExploreCatalog,
}: HeroCarouselProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [direction, setDirection] = useState<1 | -1>(1);

  const currentMovie = movies[currentIndex] || movies[0];

  const handleNext = useCallback(() => {
    setDirection(1);
    setCurrentIndex((prev) => (prev + 1) % movies.length);
  }, [movies.length]);

  const handlePrev = useCallback(() => {
    setDirection(-1);
    setCurrentIndex((prev) => (prev - 1 + movies.length) % movies.length);
  }, [movies.length]);

  // Auto-play timer (advances every 6.5 seconds when not hovered)
  useEffect(() => {
    if (isPaused || movies.length <= 1) return;
    const interval = setInterval(() => {
      handleNext();
    }, 6500);

    return () => clearInterval(interval);
  }, [isPaused, handleNext, movies.length]);

  const slideVariants: Variants = {
    enter: (dir: number) => ({
      opacity: 0,
      scale: 1.04,
      x: dir > 0 ? 40 : -40,
    }),
    center: {
      opacity: 1,
      scale: 1,
      x: 0,
      transition: {
        duration: 0.65,
        ease: 'easeOut',
      },
    },
    exit: (dir: number) => ({
      opacity: 0,
      scale: 0.98,
      x: dir > 0 ? -40 : 40,
      transition: {
        duration: 0.45,
        ease: 'easeIn',
      },
    }),
  };

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative min-h-[90vh] flex flex-col justify-between overflow-hidden bg-[#0E0F12] text-[#F4F4F5] select-none"
    >
      {/* 1. Backdrop Image with AnimatePresence */}
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <AnimatePresence custom={direction} initial={false}>
          <motion.div
            key={currentMovie.id}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            className="absolute inset-0"
          >
            <img
              src={currentMovie.backdropUrl}
              alt={currentMovie.title}
              className="w-full h-full object-cover object-center opacity-30 brightness-75 contrast-115 scale-105"
            />
          </motion.div>
        </AnimatePresence>

        {/* Clean #0E0F12 Scrims */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0E0F12] via-[#0E0F12]/80 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0E0F12] via-[#0E0F12]/65 to-transparent" />
        <div className="absolute inset-0 ambient-glow-crimson pointer-events-none opacity-60" />
      </div>

      {/* 2. Main Hero Slide Content */}
      <div className="max-w-7xl mx-auto w-full px-6 pt-14 sm:pt-20 pb-12 flex-grow flex flex-col justify-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Column: Movie Information */}
          <div className="lg:col-span-8 space-y-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentMovie.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-5"
              >
                {/* Format Badges & Tag */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E13238] text-[#F4F4F5] text-xs font-bold tracking-wide border border-[#F0444A]/50 shadow-[0_0_24px_rgba(225,50,56,0.28)]">
                    <Sparkles className="w-3.5 h-3.5 text-[#F4F4F5]" />
                    <span>NOW SHOWING PREMIERE</span>
                  </div>

                  <span className="px-2.5 py-1 rounded-md bg-[#16181D] text-xs font-mono font-bold text-[#F4F4F5] border border-white/[0.12]">
                    {currentMovie.rating}
                  </span>

                  <div className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#F5A524] text-[#0E0F12] font-bold text-xs tabular-nums shadow-sm">
                    <Star className="w-3.5 h-3.5 fill-[#0E0F12] text-[#0E0F12]" />
                    <span>{currentMovie.imdbRating}</span>
                  </div>

                  <div className="flex items-center gap-1 text-xs text-[#D4D4D8] font-medium tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-[#A1A1AA]" />
                    <span>{currentMovie.durationMinutes} mins</span>
                  </div>
                </div>

                {/* Movie Title */}
                <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-[#F4F4F5] balanced-text leading-tight">
                  {currentMovie.title}
                </h1>

                {/* Unified Subtitle & Genre Metadata */}
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-medium text-[#D4D4D8]">
                  <span className="text-[#D4D4D8] font-semibold">
                    {currentMovie.genre.join(' • ')}
                  </span>
                  <span className="text-[#71717A]">|</span>
                  <span className="text-[#D4D4D8]">{currentMovie.language}</span>
                  <span className="text-[#71717A]">|</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {currentMovie.formats.map((fmt) => (
                      <span
                        key={fmt}
                        className="px-2 py-0.5 rounded bg-[#16181D] border border-white/[0.08] text-xs text-[#D4D4D8]"
                      >
                        {fmt}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Synopsis */}
                <p className="max-w-2xl text-base sm:text-lg text-[#A1A1AA] leading-relaxed line-clamp-3 balanced-text font-normal">
                  {currentMovie.description}
                </p>

                {/* Primary Crimson Actions Row */}
                <div className="pt-3 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    data-cursor="button"
                    onClick={() => onSelectMovie(currentMovie)}
                    className="btn-crimson px-8 py-4 rounded-2xl text-base font-extrabold tracking-wide flex items-center gap-3 cursor-pointer active:scale-[0.98]"
                  >
                    <Ticket className="w-5 h-5" />
                    <span>Book Tickets Now</span>
                    <ArrowRight className="w-5 h-5 text-[#F4F4F5]/90" />
                  </button>

                  <button
                    type="button"
                    data-cursor="button"
                    onClick={onExploreCatalog}
                    className="px-6 py-4 rounded-2xl bg-[#16181D] hover:bg-white/[0.06] border border-white/[0.08] hover:border-white/[0.18] text-[#F4F4F5] font-bold text-base transition-all duration-150 active:scale-[0.98] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] cursor-pointer"
                  >
                    Explore All Movies
                  </button>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Right Column: Interactive 3D Stacked Card Deck */}
          <div className="flex justify-center items-center lg:col-span-4 w-full">
            <StackedCardDeck
              movies={movies}
              currentIndex={currentIndex}
              onSelectMovie={onSelectMovie}
              onNavigateToIndex={(idx) => {
                setDirection(idx > currentIndex ? 1 : -1);
                setCurrentIndex(idx);
              }}
              onNext={handleNext}
              onPrev={handlePrev}
            />
          </div>
        </div>
      </div>

      {/* 3. Bottom Carousel Navigation Controls & Thumbnail Strip */}
      <div className="w-full border-t border-white/[0.08] bg-[#0E0F12]/85 backdrop-blur-md py-4 z-20">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          {/* Arrow Navigation */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-cursor="button"
              onClick={handlePrev}
              aria-label="Previous movie"
              className="p-2.5 rounded-xl bg-[#16181D] border border-white/[0.08] text-[#A1A1AA] hover:text-[#F4F4F5] hover:border-[#1F8A5B] transition-all active:scale-[0.98] cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              data-cursor="button"
              onClick={handleNext}
              aria-label="Next movie"
              className="p-2.5 rounded-xl bg-[#16181D] border border-white/[0.08] text-[#A1A1AA] hover:text-[#F4F4F5] hover:border-[#1F8A5B] transition-all active:scale-[0.98] cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <span className="text-xs text-[#71717A] font-mono tabular-nums ml-2">
              <span className="text-[#34D399] font-bold">{currentIndex + 1}</span> / {movies.length}
            </span>
          </div>

          {/* Interactive Thumbnails Selector Strip */}
          <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-1 scrollbar-none">
            {movies.map((movie, idx) => {
              const isActive = idx === currentIndex;
              return (
                <button
                  key={movie.id}
                  type="button"
                  data-cursor="button"
                  onClick={() => {
                    setDirection(idx > currentIndex ? 1 : -1);
                    setCurrentIndex(idx);
                  }}
                  className={cn(
                    'flex items-center gap-2.5 px-3 py-1.5 rounded-xl transition-all duration-200 text-left shrink-0 active:scale-[0.98] cursor-pointer',
                    isActive
                      ? 'bg-[#16181D] border-[1.5px] border-[#1F8A5B] shadow-[0_8px_20px_rgba(0,0,0,0.45)]'
                      : 'bg-[#16181D]/60 border border-white/[0.06] opacity-70 hover:opacity-100 hover:border-white/[0.18]'
                  )}
                >
                  <img
                    src={movie.posterUrl}
                    alt={movie.title}
                    className="w-6 h-8 object-cover object-center rounded-md"
                  />
                  <div className="hidden md:block">
                    <span className="text-xs font-bold text-[#F4F4F5] block line-clamp-1 max-w-[120px]">
                      {movie.title}
                    </span>
                    <span className="text-[10px] text-[#F5A524] font-mono tabular-nums">
                      ★ {movie.imdbRating}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
