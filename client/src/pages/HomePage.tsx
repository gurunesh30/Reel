import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Film, Search, Sparkles, Ticket, ShieldCheck } from 'lucide-react';
import { HeroCarousel } from '../components/catalog/HeroCarousel';
import { MovieCard } from '../components/catalog/MovieCard';
import { MOCK_MOVIES, Movie } from '../services/api';
import { useBooking } from '../context/BookingContext';
import { usePrefetch } from '../hooks/usePrefetch';
import { cn } from '../utils/cn';

const EXPERIENCE_FEATURES = [
  {
    icon: Sparkles,
    label: 'Screen Format',
    title: 'IMAX Laser & 3D RealD',
    subtitle: 'Ultra dynamic contrast',
  },
  {
    icon: Film,
    label: 'Spatial Sound',
    title: 'Dolby Atmos 128Ch',
    subtitle: '360-degree object audio',
  },
  {
    icon: Ticket,
    label: 'Seating Comfort',
    title: 'VIP Plush Recliners',
    subtitle: 'Dual-motor acoustic design',
  },
  {
    icon: ShieldCheck,
    label: 'Protected Booking',
    title: '256-Bit SSL Encrypted',
    subtitle: 'Instant QR mobile pass',
  },
];

const GENRES = ['All', 'Sci-Fi', 'Action', 'Cyberpunk', 'Mystery', 'Drama', 'Adventure'];

export function HomePage() {
  const { setSelectedMovie, activeCity, selectedDate } = useBooking();
  const navigate = useNavigate();
  const { prefetchShows } = usePrefetch();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('All');

  const filteredMovies = useMemo(() => {
    return MOCK_MOVIES.filter((movie) => {
      const matchQuery =
        movie.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        movie.description.toLowerCase().includes(searchQuery.toLowerCase());
      const matchGenre = selectedGenre === 'All' || movie.genre.includes(selectedGenre);
      return matchQuery && matchGenre;
    });
  }, [searchQuery, selectedGenre]);

  const handleSelectMovie = (movie: Movie) => {
    setSelectedMovie(movie);
    navigate('/booking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="space-y-8">
      {/* 1. Cinematic Hero Carousel with 3D Stacked Deck */}
      <section className="relative">
        <HeroCarousel
          movies={MOCK_MOVIES}
          onSelectMovie={handleSelectMovie}
          onExploreCatalog={() => {
            const el = document.getElementById('catalog-matrix');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          }}
        />

        {/* Experience Highlights Strip */}
        <div className="max-w-7xl mx-auto px-6 py-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {EXPERIENCE_FEATURES.map(({ icon: Icon, label, title, subtitle }) => (
              <div
                key={label}
                className="p-4 sm:p-5 rounded-2xl bg-[#16181D] border border-white/[0.08] hover:border-white/[0.18] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-colors"
              >
                <div className="flex items-center gap-2 mb-2">
                  <Icon className="w-4 h-4 text-[#34D399] shrink-0" />
                  <span className="font-mono text-[11px] text-[#34D399] font-semibold tracking-wider uppercase">
                    {label}
                  </span>
                </div>
                <span className="text-sm font-bold text-[#F4F4F5] block">{title}</span>
                <span className="text-xs text-[#A1A1AA] mt-1 block">{subtitle}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Movie Discovery & Catalog Matrix */}
      <section id="catalog-matrix" className="max-w-7xl mx-auto px-6 py-8 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[#E13238]">
              Catalog Matrix
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#F4F4F5] balanced-text mt-1">
              Now Showing in {activeCity}
            </h2>
          </div>

          {/* Search input bar */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filter movies by title or keyword..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#16181D] border border-white/[0.08] text-sm text-[#F4F4F5] placeholder-[#71717A] focus:border-[#1F8A5B] focus:ring-1 focus:ring-[#1F8A5B]/30 outline-none transition-all shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
            />
          </div>
        </div>

        {/* Genre Filter Strip with Framer Motion layoutId sliding pill */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
          {GENRES.map((genre) => {
            const isActive = selectedGenre === genre;
            return (
              <button
                key={genre}
                type="button"
                data-cursor="button"
                onClick={() => setSelectedGenre(genre)}
                className={cn(
                  'relative px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors duration-200 shrink-0 cursor-pointer active:scale-[0.98]',
                  isActive
                    ? 'text-[#F4F4F5]'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5] bg-[#16181D] border border-white/[0.08] hover:border-white/[0.18]'
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="activeGenrePill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-[#1F8A5B] border border-[#34D399]/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]"
                  />
                )}
                <span className="relative z-10">{genre}</span>
              </button>
            );
          })}
        </div>

        {/* Movies Matrix Grid: 3 columns when <= 6 items to avoid orphan 5th card */}
        <div
          className={cn(
            'grid gap-6',
            filteredMovies.length <= 6
              ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
          )}
        >
          {filteredMovies.map((movie) => (
            <MovieCard
              key={movie.id}
              movie={movie}
              onSelect={handleSelectMovie}
              onHoverPrefetch={(id) => prefetchShows(id, selectedDate, activeCity)}
            />
          ))}
        </div>

        {filteredMovies.length === 0 && (
          <div className="py-20 text-center space-y-3">
            <Film className="w-10 h-10 text-[#71717A] mx-auto" />
            <p className="text-[#A1A1AA] font-medium">No movies found matching "{searchQuery}"</p>
            <button
              type="button"
              data-cursor="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedGenre('All');
              }}
              className="px-4 py-2 rounded-xl bg-[#16181D] border border-white/[0.12] text-xs font-semibold text-[#F4F4F5] hover:border-white/[0.24] active:scale-[0.98] transition-all cursor-pointer"
            >
              Clear Filters
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
