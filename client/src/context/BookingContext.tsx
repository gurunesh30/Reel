import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Movie, Show, Seat, BookingReceipt, MOCK_MOVIES } from '../services/api';

export interface UserProfile {
  name: string;
  email: string;
  isGuest?: boolean;
  tier?: string;
}

interface PersistedBookingState {
  activeCity: string;
  selectedMovie: Movie;
  selectedDate: string;
  selectedShow: Show | null;
  selectedSeats: Seat[];
  holdExpiresAt: number | null;
}

interface BookingContextType {
  // Auth state
  currentUser: UserProfile;
  login: (user: UserProfile) => void;
  logout: () => void;
  // Navigation / location state
  activeCity: string;
  setActiveCity: (city: string) => void;
  // Selected movie & schedule state
  selectedMovie: Movie;
  setSelectedMovie: (movie: Movie) => void;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  selectedShow: Show | null;
  setSelectedShow: (show: Show | null) => void;
  // Selected seats, hold timer & checkout state
  selectedSeats: Seat[];
  setSelectedSeats: (seats: Seat[]) => void;
  holdExpiresAt: number | null;
  setHoldExpiresAt: (expiresAt: number | null) => void;
  receipt: BookingReceipt | null;
  setReceipt: (receipt: BookingReceipt | null) => void;
  // Global modal shortcuts
  isCommandMenuOpen: boolean;
  setIsCommandMenuOpen: (open: boolean) => void;
}

const BOOKING_STORAGE_KEY = 'reel_booking_state';
const AUTH_STORAGE_KEY = 'reel_auth_user';

const DEFAULT_USER: UserProfile = {
  name: 'Cinephile Member',
  email: 'member@reelcinema.com',
  tier: 'VIP Pass Holder',
};

function loadPersistedBooking(): Partial<PersistedBookingState> {
  try {
    const raw = localStorage.getItem(BOOKING_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<PersistedBookingState>;

    // Discard expired holds so users never reload into a stale countdown
    if (parsed.holdExpiresAt && parsed.holdExpiresAt <= Date.now()) {
      return {
        ...parsed,
        selectedSeats: [],
        holdExpiresAt: null,
      };
    }
    return parsed;
  } catch {
    return {};
  }
}

const BookingContext = createContext<BookingContextType | undefined>(undefined);

export function BookingProvider({ children }: { children: ReactNode }) {
  const persisted = loadPersistedBooking();

  const [currentUser, setCurrentUser] = useState<UserProfile>(() => {
    try {
      const stored = localStorage.getItem(AUTH_STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch {
      // Fallback
    }
    return DEFAULT_USER;
  });

  const [activeCity, setActiveCity] = useState<string>(persisted.activeCity || 'Metropolis');
  const [selectedMovie, setSelectedMovie] = useState<Movie>(persisted.selectedMovie || MOCK_MOVIES[0]);
  const [selectedDate, setSelectedDate] = useState<string>(persisted.selectedDate || '2026-11-01');
  const [selectedShow, setSelectedShow] = useState<Show | null>(persisted.selectedShow ?? null);
  const [selectedSeats, setSelectedSeats] = useState<Seat[]>(persisted.selectedSeats || []);
  const [holdExpiresAt, setHoldExpiresAt] = useState<number | null>(persisted.holdExpiresAt ?? null);
  const [receipt, setReceipt] = useState<BookingReceipt | null>(null);
  const [isCommandMenuOpen, setIsCommandMenuOpen] = useState<boolean>(false);

  // Persist booking state across reloads (including active hold timer)
  useEffect(() => {
    try {
      const state: PersistedBookingState = {
        activeCity,
        selectedMovie,
        selectedDate,
        selectedShow,
        selectedSeats,
        holdExpiresAt,
      };
      localStorage.setItem(BOOKING_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [activeCity, selectedMovie, selectedDate, selectedShow, selectedSeats, holdExpiresAt]);

  const login = (user: UserProfile) => {
    setCurrentUser(user);
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    } catch {
      // Ignore storage errors
    }
  };

  const logout = () => {
    const guestUser: UserProfile = {
      name: 'Guest Cinephile',
      email: 'guest@reelcinema.com',
      isGuest: true,
      tier: 'Standard',
    };
    setCurrentUser(guestUser);
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  return (
    <BookingContext.Provider
      value={{
        currentUser,
        login,
        logout,
        activeCity,
        setActiveCity,
        selectedMovie,
        setSelectedMovie,
        selectedDate,
        setSelectedDate,
        selectedShow,
        setSelectedShow,
        selectedSeats,
        setSelectedSeats,
        holdExpiresAt,
        setHoldExpiresAt,
        receipt,
        setReceipt,
        isCommandMenuOpen,
        setIsCommandMenuOpen,
      }}
    >
      {children}
    </BookingContext.Provider>
  );
}

export function useBooking() {
  const context = useContext(BookingContext);
  if (!context) {
    throw new Error('useBooking must be used within a BookingProvider');
  }
  return context;
}
