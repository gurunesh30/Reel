/**
 * Interactive Seat Item Component
 * Implements Page 4 Seat Matrix with 4 distinct status states,
 * Micro-UX #10 (12px invisible touch hit-slop), and tactile micro-bounce animations.
 */

import React from 'react';
import { motion } from 'framer-motion';
import { Seat } from '../../services/api';
import { cn } from '../../utils/cn';

interface SeatItemProps {
  seat: Seat;
  rowIndex?: number;
  colIndex?: number;
  onToggle: (seatId: string) => void;
  onNavigate?: (rowIdx: number, colIdx: number, key: string) => void;
}

export function SeatItem({ seat, rowIndex = 0, colIndex = 0, onToggle, onNavigate }: SeatItemProps) {
  // Visual & interaction precedence: server finality (BOOKED) ALWAYS outranks held/selected state
  const isBooked = seat.status === 'booked';
  const isHeldByOthers = !isBooked && seat.status === 'held_by_others';
  const isHeldByYou = !isBooked && !isHeldByOthers && seat.status === 'held_by_you';
  const isClickable = !isBooked && !isHeldByOthers;

  const getStatusStyles = () => {
    if (isBooked) {
      return 'bg-[#0F1115] border border-white/5 text-gray-700 cursor-not-allowed opacity-40';
    }
    if (isHeldByOthers) {
      return 'seat-crosshatch-crimson cursor-not-allowed';
    }
    if (isHeldByYou) {
      return 'bg-[#26523C] border-2 border-emerald-400 text-white shadow-[0_0_14px_#26523C] ring-2 ring-emerald-500/50';
    }
    return 'border border-[#26523C] bg-[#16191E] text-gray-400 hover:border-emerald-400 hover:bg-[#1B3B2B]/50 hover:text-white';
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      onNavigate?.(rowIndex, colIndex, e.key);
    }
  };

  return (
    <div className="relative p-[6px] -m-[6px]" role="gridcell">
      {/* 12px Invisible Touch Hit Slop Target for Mobile */}
      <motion.button
        type="button"
        disabled={!isClickable}
        aria-disabled={!isClickable}
        data-seat-row={rowIndex}
        data-seat-col={colIndex}
        onClick={() => {
          if (isClickable) onToggle(seat.id);
        }}
        onKeyDown={handleKeyDown}
        whileHover={isClickable ? { scale: 1.12, zIndex: 10 } : undefined}
        whileTap={isClickable ? { scale: 0.88 } : undefined}
        transition={{ type: 'spring', stiffness: 500, damping: 25 }}
        aria-pressed={isHeldByYou}
        aria-label={`Seat ${seat.row}${seat.seatNumber}, ${seat.tier}, ${isBooked ? 'booked' : seat.status.replace(/_/g, ' ')}, $${seat.price}`}
        className={cn(
          'hit-slop-12 relative flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400',
          'w-7 h-7 sm:w-8 sm:h-8 rounded-lg text-[10px] sm:text-xs font-semibold select-none transition-colors duration-150',
          getStatusStyles(),
          seat.tier === 'VIP' ? 'font-bold' : 'font-medium'
        )}
      >
        {/* Seat Number */}
        <span className="leading-none pointer-events-none">
          {seat.seatNumber}
        </span>

        {/* VIP Small Diamond Dot */}
        {seat.tier === 'VIP' && !isBooked && seat.status === 'available' && (
          <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-amber-400 rounded-full" />
        )}
      </motion.button>
    </div>
  );
}
