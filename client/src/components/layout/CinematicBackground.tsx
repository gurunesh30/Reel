import React from 'react';

/**
 * Cinematic Charcoal Canvas Background
 * Deep #0E0F12 canvas with restrained top-edge cinema ambient lighting and vignette.
 */
export function CinematicBackground() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none -z-30 overflow-hidden select-none bg-[#0E0F12]"
    >
      {/* Subtle top-left crimson atmospheric wash */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 65% 45% at 15% 0%, rgba(225, 50, 56, 0.08) 0%, transparent 65%)',
        }}
      />

      {/* Subtle right-side forest green counterweight wash */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 55% 40% at 85% 20%, rgba(31, 138, 91, 0.06) 0%, transparent 65%)',
        }}
      />

      {/* Restrained edge vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 70% at 50% 45%, transparent 45%, rgba(7, 8, 10, 0.55) 100%)',
        }}
      />
    </div>
  );
}
