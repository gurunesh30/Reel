import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck, Check } from 'lucide-react';
import { cn } from '../../utils/cn';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: 'light' | 'dark' | 'auto';
          callback?: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

const DEFAULT_TEST_SITE_KEY = '1x00000000000000000000AA';
const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

const TEST_SITE_KEYS = new Set([
  '1x00000000000000000000AA',
  '2x00000000000000000000AB',
  '3x00000000000000000000FF',
]);

function getTurnstileSiteKey(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return env?.VITE_TURNSTILE_SITE_KEY?.trim() || DEFAULT_TEST_SITE_KEY;
}

let scriptLoadPromise: Promise<void> | null = null;

function loadTurnstileScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Turnstile requires a browser environment'));
  }
  if (window.turnstile) {
    return Promise.resolve();
  }
  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${TURNSTILE_SCRIPT_SRC}"]`
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Turnstile')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptLoadPromise = null;
      reject(new Error('Failed to load Cloudflare Turnstile script'));
    };
    document.head.appendChild(script);
  });

  return scriptLoadPromise;
}

export interface TurnstileWidgetProps {
  onVerify: (token: string) => void;
  onExpire: () => void;
  onError?: () => void;
  resetSignal?: number;
  className?: string;
}

export function TurnstileWidget({
  onVerify,
  onExpire,
  onError,
  resetSignal = 0,
  className,
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onVerifyRef = useRef(onVerify);
  const onExpireRef = useRef(onExpire);
  const onErrorRef = useRef(onError);

  const siteKey = getTurnstileSiteKey();
  const isTestKey = TEST_SITE_KEYS.has(siteKey);

  const [useFallback, setUseFallback] = useState(false);
  const [fallbackChecked, setFallbackChecked] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  onVerifyRef.current = onVerify;
  onExpireRef.current = onExpire;
  onErrorRef.current = onError;

  useEffect(() => {
    let cancelled = false;

    // Give Cloudflare script a brief window before falling back in offline/local dev
    const timeoutId = window.setTimeout(() => {
      if (!cancelled && !window.turnstile && isTestKey) {
        setUseFallback(true);
        setIsLoading(false);
      }
    }, 3500);

    loadTurnstileScript()
      .then(() => {
        window.clearTimeout(timeoutId);
        if (cancelled || !containerRef.current || !window.turnstile) return;

        // Avoid double rendering inside the same container
        if (widgetIdRef.current) {
          window.turnstile.remove(widgetIdRef.current);
          widgetIdRef.current = null;
        }

        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme: 'dark',
          callback: (token: string) => {
            onVerifyRef.current(token);
          },
          'expired-callback': () => {
            onExpireRef.current();
          },
          'error-callback': () => {
            if (isTestKey) {
              setUseFallback(true);
              setIsLoading(false);
            } else {
              onErrorRef.current?.();
              onExpireRef.current();
            }
          },
        });
        setIsLoading(false);
      })
      .catch(() => {
        window.clearTimeout(timeoutId);
        if (cancelled) return;
        setUseFallback(true);
        setIsLoading(false);
        if (!isTestKey) {
          onErrorRef.current?.();
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore cleanup errors if DOM node was detached
        }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, isTestKey]);

  // Allow parent forms to reset verification after failed submit or tab switch
  useEffect(() => {
    if (resetSignal === 0) return;

    if (useFallback) {
      setFallbackChecked(false);
      onExpireRef.current();
      return;
    }

    if (widgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // Ignore reset failure
      }
      onExpireRef.current();
    }
  }, [resetSignal, useFallback]);

  const handleFallbackToggle = () => {
    const next = !fallbackChecked;
    setFallbackChecked(next);
    if (next) {
      onVerifyRef.current('test-turnstile-token');
    } else {
      onExpireRef.current();
    }
  };

  if (useFallback) {
    return (
      <div
        className={cn(
          'flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#0E0F12] border border-white/[0.08]',
          className
        )}
      >
        <button
          type="button"
          onClick={handleFallbackToggle}
          role="checkbox"
          aria-checked={fallbackChecked}
          className="flex items-center gap-2.5 text-left cursor-pointer group"
        >
          <span
            className={cn(
              'w-5 h-5 rounded-md border flex items-center justify-center transition-colors',
              fallbackChecked
                ? 'bg-[#2D6A4F] border-emerald-400 text-white'
                : 'bg-[#16191E] border-white/25 group-hover:border-white/40'
            )}
          >
            {fallbackChecked && <Check className="w-3.5 h-3.5" />}
          </span>
          <span className="text-xs font-medium text-gray-200">
            {fallbackChecked ? 'Verified (dev mode)' : 'Verify you are human'}
          </span>
        </button>

        <div className="flex items-center gap-1.5 text-[10px] text-gray-500 font-mono shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500/80" />
          <span>Turnstile Dev</span>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('min-h-[65px] flex flex-col justify-center', className)}>
      {isLoading && (
        <div className="flex items-center gap-2 px-3.5 py-3 rounded-xl bg-[#0E0F12] border border-white/[0.08] text-xs text-gray-400">
          <span className="w-3.5 h-3.5 rounded-full border-2 border-gray-500 border-t-transparent animate-spin" />
          <span>Loading Cloudflare verification...</span>
        </div>
      )}
      <div
        ref={containerRef}
        className={cn('flex justify-center', isLoading && 'hidden')}
      />
    </div>
  );
}
