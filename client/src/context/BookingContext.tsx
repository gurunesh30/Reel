import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { api, Movie, Show, Seat, BookingReceipt, MOCK_MOVIES } from '../services/api';

export interface UserProfile {
  name: string;
  email: string;
  isGuest?: boolean;
  tier?: string;
}

export interface PendingBookingContext {
  showId: string;
  seatIds: string[];
  holdExpiresAt: number | null;
  returnTo: string;
}

interface PersistedBookingState {
  activeCity: string;
  selectedMovie: Movie;
  selectedDate: string;
  selectedShow: Show | null;
  selectedSeats: Seat[];
  holdExpiresAt: number | null;
}

export interface ClaimGuestHoldResult {
  success: boolean;
  showId: string;
  claimed: string[];
  expired: string[];
  conflicts: string[];
  expiresAt: number | null;
}

interface BookingContextType {
  // Auth state
  currentUser: UserProfile;
  guestSessionId: string;
  accessToken: string | null;
  login: (user: UserProfile, accessToken?: string) => void;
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
  // Pending checkout auth-recovery helpers
  savePendingBooking: (pending: PendingBookingContext) => void;
  getPendingBooking: () => PendingBookingContext | null;
  clearPendingBooking: () => void;
  claimGuestHold: (override?: {
    showId?: string;
    seatIds?: string[];
    userId?: string;
    accessToken?: string;
  }) => Promise<ClaimGuestHoldResult>;
  // Global modal shortcuts
  isCommandMenuOpen: boolean;
  setIsCommandMenuOpen: (open: boolean) => void;
}

const BOOKING_STORAGE_KEY = 'reel_booking_state';
const AUTH_STORAGE_KEY = 'reel_auth_user';
const GUEST_SESSION_KEY = 'reel_guest_session_id';
const PENDING_BOOKING_KEY = 'reel_pending_booking';
const ACCESS_TOKEN_KEY = 'reel_access_token';

const DEFAULT_GUEST_USER: UserProfile = {
  name: 'Guest Cinephile',
  email: 'guest@reelcinema.com',
  isGuest: true,
  tier: 'Guest Access',
};

function generateGuestSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `guest-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getOrCreateGuestSessionId(): string {
  try {
    const existing = localStorage.getItem(GUEST_SESSION_KEY);
    if (existing) return existing;
    const created = generateGuestSessionId();
    localStorage.setItem(GUEST_SESSION_KEY, created);
    return created;
  } catch {
    return generateGuestSessionId();
  }
}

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

  const [guestSessionId] = useState<string>(() => getOrCreateGuestSessionId());

  const [currentUser, setCurrentUser] = useState<UserProfile>(() => {
    try {
      const stored = localStorage.getItem(AUTH_STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch {
      // Fallback to guest
    }
    return DEFAULT_GUEST_USER;
  });

  const [accessToken, setAccessToken] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(ACCESS_TOKEN_KEY);
    } catch {
      return null;
    }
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

  const login = (user: UserProfile, token?: string) => {
    setCurrentUser(user);
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
      if (token) {
        setAccessToken(token);
        sessionStorage.setItem(ACCESS_TOKEN_KEY, token);
      } else if (user.isGuest) {
        setAccessToken(null);
        sessionStorage.removeItem(ACCESS_TOKEN_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const logout = () => {
    setCurrentUser(DEFAULT_GUEST_USER);
    setAccessToken(null);
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    } catch {
      // Ignore
    }
  };

  const savePendingBooking = useCallback((pending: PendingBookingContext) => {
    try {
      sessionStorage.setItem(PENDING_BOOKING_KEY, JSON.stringify(pending));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const getPendingBooking = useCallback((): PendingBookingContext | null => {
    try {
      const raw = sessionStorage.getItem(PENDING_BOOKING_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as PendingBookingContext;
    } catch {
      return null;
    }
  }, []);

  const clearPendingBooking = useCallback(() => {
    try {
      sessionStorage.removeItem(PENDING_BOOKING_KEY);
    } catch {
      // Ignore
    }
  }, []);

  const claimGuestHold = useCallback(
    async (override?: {
      showId?: string;
      seatIds?: string[];
      userId?: string;
      accessToken?: string;
    }): Promise<ClaimGuestHoldResult> => {
      const pending = getPendingBooking();
      const showId = override?.showId ?? pending?.showId ?? selectedShow?.id ?? '';
      const seatIds = override?.seatIds ?? pending?.seatIds ?? selectedSeats.map((s) => s.id);
      const userId = override?.userId ?? currentUser.email;
      const token = override?.accessToken ?? accessToken ?? undefined;

      const result = await api.claimHold({
        showId,
        seatIds,
        guestSessionId,
        userId,
        accessToken: token,
      });

      // Preserve the existing hold expiration timestamp without extending it
      if (result.expiresAt !== null) {
        setHoldExpiresAt(result.expiresAt);
      }

      return result;
    },
    [getPendingBooking, selectedShow, selectedSeats, currentUser.email, accessToken, guestSessionId]
  );

  return (
    <BookingContext.Provider
      value={{
        currentUser,
        guestSessionId,
        accessToken,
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
        savePendingBooking,
        getPendingBooking,
        clearPendingBooking,
        claimGuestHold,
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
