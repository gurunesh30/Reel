/**
 * Movie Discovery Card Component
 * Implements Page 2 Catalog Matrix Card with Blurhash Placeholders (Micro-UX #6),
 * Query Prefetching (Micro-UX #5), Balanced Headlines (Micro-UX #12),
 * and View Transition layout morphing (Micro-UX #7).
 */

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Blurhash } from 'react-blurhash';
import { Star, Clock, MapPin } from 'lucide-react';
import { Movie } from '../../services/api';
import { cn } from '../../utils/cn';

interface MovieCardProps {
  movie: Movie;
  onSelect: (movie: Movie) => void;
  onHoverPrefetch?: (movieId: string) => void;
  nearbyTheatreName?: string;
  nearbyDistanceKm?: number;
}

export function MovieCard({
  movie,
  onSelect,
  onHoverPrefetch,
  nearbyTheatreName = 'Grand Rex IMAX',
  nearbyDistanceKm = 1.4,
}: MovieCardProps) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  // Handle cached/preloaded images so Blurhash never lingers over a loaded poster
  useEffect(() => {
    setImageError(false);
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setImageLoaded(true);
    } else {
      setImageLoaded(false);
    }
  }, [movie.posterUrl]);

  const handleMouseEnter = () => {
    if (onHoverPrefetch) {
      onHoverPrefetch(movie.id);
    }
  };

  const visibleFormats = movie.formats.slice(0, 2);
  const overflowFormatCount = Math.max(0, movie.formats.length - 2);

  return (
    <motion.div
      data-cursor="book"
      whileTap={{ scale: 0.98 }}
      onMouseEnter={handleMouseEnter}
      onFocus={handleMouseEnter}
      onClick={() => onSelect(movie)}
      className="group flex flex-col rounded-2xl bg-[#16181D] border border-white/[0.08] hover:border-white/20 hover:-translate-y-1 shadow-[0_10px_28px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.06)] transition-[transform,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer overflow-hidden relative"
    >
      {/* Poster Media Box */}
      <div className="relative w-full aspect-[2/3] overflow-hidden bg-[#0E0F12]">
        {/* Blurhash placeholder shown strictly while poster is loading */}
        {!imageLoaded && !imageError && movie.blurHash && (
          <div className="absolute inset-0 z-0 pointer-events-none">
            <Blurhash
              hash={movie.blurHash}
              width="100%"
              height="100%"
              resolutionX={32}
              resolutionY={32}
              punch={1}
            />
          </div>
        )}

        {/* High-Resolution Poster Image */}
        <img
          ref={imgRef}
          src={movie.posterUrl}
          alt={movie.title}
          onLoad={() => setImageLoaded(true)}
          onError={() => {
            setImageError(true);
            setImageLoaded(true);
          }}
          className={cn(
            'relative z-[1] w-full h-full object-cover object-center transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]',
            imageLoaded ? 'opacity-100' : 'opacity-0'
          )}
        />

        {/* Top Floating Badges */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between z-10 pointer-events-none">
          <span className="px-2 py-0.5 text-[11px] font-mono font-bold rounded-md bg-[#0E0F12]/80 backdrop-blur-sm text-[#F4F4F5] border border-white/[0.12]">
            {movie.rating}
          </span>
          <div className="flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-md bg-[#F5A524] text-[#0E0F12] tabular-nums shadow-md">
            <Star className="w-3 h-3 fill-[#0E0F12] text-[#0E0F12]" />
            <span>{movie.imdbRating}</span>
          </div>
        </div>

        {/* Bottom edge vignette so poster stays crisp */}
        <div className="absolute inset-x-0 bottom-0 h-20 z-[2] bg-gradient-to-t from-[#16181D] via-[#16181D]/45 to-transparent pointer-events-none" />
      </div>

      {/* Card Content & Details */}
      <div className="flex flex-col flex-grow p-4 pt-3 z-10 space-y-2.5">
        {/* Movie Title with Balanced Text */}
        <h3 className="text-lg font-bold text-[#F4F4F5] group-hover:text-[#34D399] transition-colors line-clamp-1 balanced-text">
          {movie.title}
        </h3>

        {/* Metadata info row */}
        <div className="flex items-center text-xs text-[#A1A1AA] gap-2.5">
          <div className="flex items-center gap-1 shrink-0 tabular-nums">
            <Clock className="w-3.5 h-3.5 text-[#71717A]" />
            <span>{movie.durationMinutes} mins</span>
          </div>
          <span className="text-[#71717A]">•</span>
          <span className="line-clamp-1">{movie.genre.slice(0, 2).join(', ')}</span>
        </div>

        {/* Format Tags (max 2 visible + overflow count) */}
        <div className="flex items-center gap-1.5 pt-0.5 overflow-hidden">
          {visibleFormats.map((fmt) => (
            <span
              key={fmt}
              className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#1F8A5B]/15 border border-[#1F8A5B]/40 text-[#34D399] whitespace-nowrap"
            >
              {fmt}
            </span>
          ))}
          {overflowFormatCount > 0 && (
            <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-[#A1A1AA] tabular-nums whitespace-nowrap">
              +{overflowFormatCount}
            </span>
          )}
        </div>

        {/* Theatre Proximity Badge */}
        <div className="flex items-center justify-between pt-2.5 mt-auto border-t border-white/[0.08] text-xs text-[#A1A1AA]">
          <div className="flex items-center gap-1.5 text-[#34D399] min-w-0">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate max-w-[160px] font-medium">{nearbyTheatreName}</span>
          </div>
          <span className="text-[11px] font-mono text-[#71717A] tabular-nums shrink-0 ml-2">
            {nearbyDistanceKm} km
          </span>
        </div>
      </div>
    </motion.div>
  );
}
