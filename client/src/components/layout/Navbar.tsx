import React from 'react';
import { NavLink } from 'react-router-dom';
import { Film, Compass, Search, User, Ticket, CreditCard, LogIn } from 'lucide-react';
import { useBooking } from '../../context/BookingContext';
import { cn } from '../../utils/cn';

export function Navbar() {
  const { currentUser, activeCity, setIsCommandMenuOpen, selectedSeats } = useBooking();

  return (
    <nav className="sticky top-0 z-40 w-full bg-[#0E0F12]/80 backdrop-blur-md border-b border-white/[0.06] py-3.5 transition-colors">
      <div className="max-w-7xl mx-auto px-6 flex items-center justify-between gap-4">
        {/* Brand Logo & Name */}
        <NavLink
          to="/home"
          data-cursor="button"
          className="flex items-center gap-2.5 group cursor-pointer active:scale-[0.98] transition-transform"
        >
          <div className="w-9 h-9 rounded-xl bg-[#E13238] flex items-center justify-center shadow-[0_0_20px_rgba(225,50,56,0.28)] group-hover:bg-[#F0444A] transition-colors">
            <Film className="w-5 h-5 text-[#F4F4F5]" />
          </div>
          <div className="flex flex-col">
            <span className="text-lg font-black tracking-wider text-[#F4F4F5] flex items-center gap-1.5 leading-none">
              REEL{' '}
              <span className="text-[10px] text-[#F4F4F5] font-mono font-bold tracking-widest bg-[#E13238]/20 px-1.5 py-0.5 rounded border border-[#E13238]/40">
                CINEMA
              </span>
            </span>
            <span className="text-[9px] text-[#71717A] font-semibold tracking-widest mt-1 uppercase">
              Laser IMAX Experience
            </span>
          </div>
        </NavLink>

        {/* Center Route Links */}
        <div className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm font-semibold">
          <NavLink
            to="/home"
            data-cursor="button"
            className={({ isActive }) =>
              cn(
                'px-3.5 py-1.5 rounded-xl border transition-all duration-150 active:scale-[0.98]',
                isActive
                  ? 'bg-[#16181D] text-[#F4F4F5] border-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                  : 'border-transparent text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-white/[0.04]'
              )
            }
          >
            Home
          </NavLink>

          <NavLink
            to="/booking"
            data-cursor="button"
            className={({ isActive }) =>
              cn(
                'px-3.5 py-1.5 rounded-xl border transition-all duration-150 active:scale-[0.98] flex items-center gap-1.5',
                isActive
                  ? 'bg-[#1F8A5B]/20 text-[#34D399] border-[#1F8A5B]/60'
                  : 'border-transparent text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-white/[0.04]'
              )
            }
          >
            <Ticket className="w-3.5 h-3.5 text-[#34D399]" />
            <span>Booking</span>
          </NavLink>

          <NavLink
            to="/payment"
            data-cursor="button"
            className={({ isActive }) =>
              cn(
                'px-3.5 py-1.5 rounded-xl border transition-all duration-150 active:scale-[0.98] flex items-center gap-1.5 relative',
                isActive
                  ? 'bg-[#E13238]/15 text-[#F4F4F5] border-[#E13238]/60'
                  : 'border-transparent text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-white/[0.04]'
              )
            }
          >
            <CreditCard className="w-3.5 h-3.5 text-[#E13238]" />
            <span>Payment</span>
            {selectedSeats.length > 0 && (
              <span className="ml-1 min-w-5 h-5 px-1 rounded-full bg-[#E13238] text-[#F4F4F5] text-[10px] font-bold font-mono tabular-nums flex items-center justify-center">
                {selectedSeats.length}
              </span>
            )}
          </NavLink>
        </div>

        {/* Right Controls: City Pill + Cmd+K + Auth */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* City Pill */}
          <button
            type="button"
            data-cursor="button"
            onClick={() => setIsCommandMenuOpen(true)}
            title="Change City"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#16181D] border border-[#1F8A5B]/50 hover:border-[#1F8A5B] text-xs font-semibold text-[#34D399] transition-all duration-150 active:scale-[0.98] cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-[#34D399]" />
            <span className="hidden xs:inline">{activeCity}</span>
          </button>

          {/* Command Menu Shortcut Trigger (Cmd+K) */}
          <button
            type="button"
            data-cursor="button"
            onClick={() => setIsCommandMenuOpen(true)}
            aria-label="Open command menu"
            className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#16181D] hover:bg-white/[0.06] border border-white/[0.08] hover:border-white/[0.18] text-xs text-[#A1A1AA] hover:text-[#F4F4F5] transition-all duration-150 active:scale-[0.98] cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="font-mono text-[11px] bg-white/[0.06] px-1.5 py-0.5 rounded text-[#A1A1AA]">
              Cmd+K
            </span>
          </button>

          {/* User Account / Sign In */}
          <NavLink
            to="/login"
            data-cursor="button"
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all duration-150 active:scale-[0.98] cursor-pointer',
                isActive
                  ? 'bg-[#E13238] text-[#F4F4F5] border-[#F0444A]/60 shadow-[0_0_24px_rgba(225,50,56,0.28)]'
                  : currentUser.isGuest
                  ? 'bg-[#16181D] hover:bg-white/[0.06] text-[#F4F4F5] border-white/[0.08] hover:border-[#E13238]/50'
                  : 'bg-[#1F8A5B] hover:bg-[#239c67] text-[#F4F4F5] border-[#34D399]/40'
              )
            }
          >
            {currentUser.isGuest ? (
              <>
                <LogIn className="w-3.5 h-3.5 text-[#E13238]" />
                <span className="hidden sm:inline">Sign In</span>
              </>
            ) : (
              <>
                <User className="w-3.5 h-3.5 text-[#F4F4F5]" />
                <span className="hidden sm:inline">{currentUser.name.split(' ')[0]}</span>
              </>
            )}
          </NavLink>
        </div>
      </div>
    </nav>
  );
}
