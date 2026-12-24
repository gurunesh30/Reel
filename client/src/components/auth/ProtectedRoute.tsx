import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useBooking } from '../../context/BookingContext';

interface ProtectedRouteProps {
  children: React.ReactElement;
}

/**
 * Route guard for authenticated checkout pages.
 * Redirects guest sessions to /auth?redirect=... while preserving the intended return path.
 */
export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { currentUser } = useBooking();
  const location = useLocation();

  if (currentUser.isGuest) {
    return (
      <Navigate
        to={`/auth?redirect=${encodeURIComponent(location.pathname)}`}
        state={{ from: location.pathname }}
        replace
      />
    );
  }

  return children;
}
