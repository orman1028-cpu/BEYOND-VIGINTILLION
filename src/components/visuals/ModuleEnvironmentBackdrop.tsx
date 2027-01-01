import { useEffect, useState } from 'react';
import type { NavTab } from '../../engine/types';
import { getModuleEnvironment } from './environmentRegistry';

interface ModuleEnvironmentBackdropProps {
  moduleId: NavTab;
  performanceMode?: boolean;
}

/**
 * Full-viewport living architectural backdrop for non-dashboard modules.
 * DashboardView owns its own full-bleed interactive Wealth Core Observatory.
 */
export function ModuleEnvironmentBackdrop({
  moduleId,
  performanceMode = false,
}: ModuleEnvironmentBackdropProps) {
  const env = getModuleEnvironment(moduleId);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  if (env.disableBackdrop) return null;

  const activeSrc = isMobileViewport && env.mobileImageSrc ? env.mobileImageSrc : env.imageSrc;
  const showImage = !performanceMode && failedSrc !== activeSrc;
  const objectPosition = isMobileViewport ? env.focalMobile : env.focalDesktop;
  const isDashboard = moduleId === 'dashboard';

  return (
    <div
      aria-hidden="true"
      data-testid="module-environment-backdrop"
      data-env-asset={env.assetId}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#000000]"
    >
      {showImage && (
        <img
          key={activeSrc}
          src={activeSrc}
          alt=""
          loading={env.optimization}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(activeSrc)}
          className="h-full w-full object-cover transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{
            objectPosition,
            opacity: env.ambientOpacity,
          }}
        />
      )}

      {/* Subtle contextual warm-gold atmospheric zenith glow */}
      <div
        className="absolute inset-0"
        style={{
          background: isDashboard
            ? 'radial-gradient(circle at 50% 44%, rgba(212,175,55,0.12), transparent 58%)'
            : `radial-gradient(ellipse 80% 55% at 72% 18%, ${env.atmosphereGlow}, transparent 68%)`,
        }}
      />

      {/* Measured dark obsidian scrim ensuring >= 4.5:1 foreground legibility across every panel & transparent header */}
      <div
        className="absolute inset-0"
        style={{
          background: isDashboard
            ? 'radial-gradient(circle at 50% 44%, rgba(0,0,0,0.20) 0%, rgba(0,0,0,0.68) 62%, rgba(0,0,0,0.95) 100%), linear-gradient(180deg, rgba(0,0,0,0.48) 0%, rgba(0,0,0,0.18) 24%, rgba(0,0,0,0.26) 72%, rgba(0,0,0,0.95) 100%)'
            : 'linear-gradient(180deg, rgba(0,0,0,0.64) 0%, rgba(0,0,0,0.52) 42%, rgba(0,0,0,0.90) 100%), linear-gradient(90deg, rgba(0,0,0,0.80) 0%, rgba(0,0,0,0.46) 58%, rgba(0,0,0,0.32) 100%)',
        }}
      />
    </div>
  );
}
