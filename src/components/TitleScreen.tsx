import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Loader2, LogOut } from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { PwaControls } from './PwaControls';
import { ServerStatusBadges } from './ServerStatusBadges';
import { formatMoney } from '../utils/format';
import {
  getCurrentSession,
  signInWithGoogle,
  signOutCurrentSession,
  subscribeToAuthChanges,
} from '../lib/supabaseAuth';
import { isSupabaseConfigured } from '../lib/supabaseClient';
import type { BigNum } from '../engine/bigNum';
import type { GameSettings } from '../engine/types';

interface TitleScreenProps {
  hasSave: boolean;
  employmentOfferPending?: boolean;
  savedWealth?: BigNum;
  settings: GameSettings;
  onStart: () => void;
}

const TITLE_BG_PATH = `${import.meta.env.BASE_URL}src/assets/images/title_cosmic_vault_1798100572663.jpg`;
const TITLE_LOGO_PATH = `${import.meta.env.BASE_URL}assets/aistudio/Gemini_Generated_Image_2f67c4c1.png`;

function readOAuthCallbackError(): string | null {
  if (typeof window === 'undefined') return null;

  const queryParams = new URLSearchParams(window.location.search);
  const hashRaw = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const hashParams = new URLSearchParams(hashRaw);

  const errorDescription =
    queryParams.get('error_description') ??
    hashParams.get('error_description') ??
    queryParams.get('error') ??
    hashParams.get('error');

  if (!errorDescription) return null;

  const cleanedUrl = new URL(window.location.href);
  cleanedUrl.searchParams.delete('error');
  cleanedUrl.searchParams.delete('error_code');
  cleanedUrl.searchParams.delete('error_description');
  if (hashParams.has('error') || hashParams.has('error_description')) {
    cleanedUrl.hash = '';
  }
  window.history.replaceState({}, document.title, cleanedUrl.toString());

  return errorDescription;
}

function getPlayerDisplayLabel(session: Session): string {
  const meta = session.user.user_metadata as Record<string, unknown> | undefined;
  const rawName =
    (typeof meta?.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta?.name === 'string' && meta.name.trim()) ||
    '';

  if (rawName) return rawName;
  return session.user.email?.trim() || 'Google Account';
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function TitleScreen({
  hasSave,
  employmentOfferPending = false,
  savedWealth,
  settings,
  onStart,
}: TitleScreenProps) {
  const supabaseReady = isSupabaseConfigured();
  const [imgError, setImgError] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [authChecking, setAuthChecking] = useState(supabaseReady);
  const [authPending, setAuthPending] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [authError, setAuthError] = useState<string | null>(() => readOAuthCallbackError());

  const isAuthenticated = Boolean(session);

  useEffect(() => {
    if (!supabaseReady) {
      setAuthChecking(false);
      return;
    }

    let active = true;
    let unsubscribe: (() => void) | null = null;

    try {
      unsubscribe = subscribeToAuthChanges((_event, nextSession) => {
        if (!active) return;
        setSession(nextSession);
        setAuthChecking(false);
        if (nextSession) {
          setAuthPending(false);
          setAuthError(null);
        }
      });
    } catch (error) {
      if (active) {
        setAuthChecking(false);
        setAuthError(
          error instanceof Error ? error.message : 'Unable to initialize Google Sign-In.'
        );
      }
    }

    getCurrentSession()
      .then((initialSession) => {
        if (!active) return;
        setSession(initialSession);
      })
      .catch((error) => {
        if (!active) return;
        setAuthError(
          error instanceof Error ? error.message : 'Unable to verify your sign-in session.'
        );
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [supabaseReady]);

  const handleGoogleSignIn = useCallback(async () => {
    if (authPending || authChecking) return;

    if (!supabaseReady) {
      setAuthError('Google Sign-In is not configured for this environment yet.');
      return;
    }

    setAuthError(null);
    setAuthPending(true);

    try {
      await signInWithGoogle();
    } catch (error) {
      setAuthPending(false);
      setAuthError(
        error instanceof Error
          ? error.message
          : 'Unable to connect to Google Sign-In. Please try again.'
      );
    }
  }, [authChecking, authPending, supabaseReady]);

  const handleSignOut = useCallback(async () => {
    if (signingOut || !supabaseReady) return;

    setSigningOut(true);
    setAuthError(null);
    try {
      await signOutCurrentSession();
      setSession(null);
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : 'Unable to sign out right now. Please try again.'
      );
    } finally {
      setSigningOut(false);
    }
  }, [signingOut, supabaseReady]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'BUTTON' ||
          target.tagName === 'A' ||
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onStart]);

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden overflow-y-auto bg-[#000000] text-[#FFFFFF] flex flex-col safe-pb">
      {/* Atmospheric cosmic vault backdrop */}
      {!imgError ? (
        <img
          src={TITLE_BG_PATH}
          alt="Obsidian and brushed gold cosmic observatory vault"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 72% 45%, rgba(212,175,55,0.14), transparent 45%), #000000',
          }}
        />
      )}

      {/* Measured contrast scrim preserving left calm negative space */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(95deg, rgba(0,0,0,0.94) 0%, rgba(0,0,0,0.78) 44%, rgba(0,0,0,0.32) 78%, rgba(0,0,0,0.58) 100%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(0,0,0,0.5) 0%, transparent 25%, transparent 75%, rgba(0,0,0,0.88) 100%)',
        }}
      />

      {/* Responsive top-right Supabase backend status labels */}
      <ServerStatusBadges />

      {/* Main focal lockup */}
      <main className="relative z-10 flex-1 flex flex-col justify-center px-6 sm:px-12 lg:px-20 pt-16 sm:pt-14 pb-10 max-w-4xl">
        {/* Original transparent BV brand logo — no border, frame, shadow, or edits */}
        <div className="mb-3 sm:mb-4">
          {!logoError ? (
            <img
              src={TITLE_LOGO_PATH}
              alt="Beyond Vigintillion"
              width={208}
              height={208}
              decoding="async"
              onError={() => setLogoError(true)}
              className="h-32 w-32 sm:h-44 sm:w-44 lg:h-52 lg:w-52 aspect-square object-contain"
            />
          ) : (
            <span
              aria-hidden="true"
              className="text-gold-metallic text-3xl font-semibold tracking-[0.16em]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              BV
            </span>
          )}
        </div>

        <h1
          className="text-4xl sm:text-6xl lg:text-7xl font-semibold tracking-[0.06em] text-[#E8C875] leading-[1.06]"
          style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
        >
          Beyond Vigintillion
        </h1>

        <p className="mt-4 sm:mt-5 text-sm sm:text-base tracking-[0.02em] text-[#A1A1AA] max-w-xl leading-relaxed">
          Build businesses. Expand 15 interconnected industries. Master deterministic upgrades and
          accumulate sovereign wealth beyond 10⁶³ and Googol.
        </p>

        {hasSave && savedWealth && (
          <div className="mt-5 flex flex-wrap items-center gap-2 sm:gap-3 text-sm text-[#A1A1AA]">
            <span>Saved empire wealth</span>
            <span aria-hidden="true" className="text-[#71717A]">
              ·
            </span>
            <span className="font-mono tabular-nums text-[#E8C875] font-medium">
              {formatMoney(savedWealth, settings)}
            </span>
          </div>
        )}

        <div className="mt-7 sm:mt-10 grid grid-cols-1 sm:inline-grid sm:grid-flow-col sm:auto-cols-fr gap-3 w-full max-w-[320px] sm:w-auto sm:max-w-none">
          {!isAuthenticated && (
            <button
              type="button"
              data-auth="google"
              disabled={authChecking || authPending}
              onClick={() => void handleGoogleSignIn()}
              className="inline-flex h-12 w-full items-center justify-center gap-3 px-6 text-sm font-semibold tracking-[0.01em] bg-white border-0 text-[#1F1F1F] hover:bg-neutral-100 disabled:opacity-80 disabled:cursor-wait active:scale-[0.988] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] rounded-sm cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap"
            >
              {authChecking || authPending ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <GoogleMark />
              )}
              <span>
                {authChecking
                  ? 'Checking session...'
                  : authPending
                    ? 'Connecting to Google...'
                    : 'Continue with Google'}
              </span>
            </button>
          )}

          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="inline-flex h-12 w-full items-center justify-center gap-2.5 px-6 text-sm font-semibold tracking-[0.03em] bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] active:scale-[0.988] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] rounded-sm cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8C875] whitespace-nowrap"
          >
            <span>
              {employmentOfferPending && hasSave
                ? 'Review Employment Offer'
                : hasSave
                  ? 'Continue Empire'
                  : 'Enter Empire'}
            </span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>

          {employmentOfferPending && hasSave && (
            <p className="text-xs leading-relaxed text-[#E8C875]">
              Employment acceptance is required before entering the game world.
            </p>
          )}

          <PwaControls showInstallButton />
        </div>

        {isAuthenticated && session && (
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#A1A1AA]">
            <span>
              Signed in as{' '}
              <span className="text-[#E8C875] font-medium">{getPlayerDisplayLabel(session)}</span>
            </span>
            <span aria-hidden="true" className="text-[#71717A]">
              ·
            </span>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1 text-[#A1A1AA] hover:text-[#E8C875] disabled:opacity-50 transition-colors cursor-pointer underline underline-offset-2"
            >
              <LogOut className="h-3 w-3" aria-hidden="true" />
              <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
            </button>
          </div>
        )}

        {authError && (
          <p role="alert" className="mt-3.5 max-w-md text-xs leading-relaxed text-[#E8C875]">
            {authError}
          </p>
        )}
      </main>

      {/* Quiet bottom control hint — responsive so mobile never clips */}
      <footer className="relative z-10 px-6 sm:px-12 lg:px-20 pb-6 sm:pb-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-400">
        <span className="sm:hidden">
          {employmentOfferPending && hasSave
            ? 'Tap to review your employment offer'
            : hasSave
              ? 'Tap Continue Empire to resume'
              : 'Tap Enter Empire to begin'}
        </span>
        <span className="hidden sm:inline">Press Enter or Space to continue</span>
        <span aria-hidden="true" className="hidden sm:inline text-neutral-600">
          ·
        </span>
        <span className="hidden sm:inline">Keys 1–9 switch views inside</span>
        <span aria-hidden="true" className="text-neutral-600">
          ·
        </span>
        <span>Progress saves automatically</span>
      </footer>
    </div>
  );
}
