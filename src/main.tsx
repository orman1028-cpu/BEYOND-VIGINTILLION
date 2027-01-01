import '@fontsource/cinzel/500.css';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '@fontsource/manrope/600.css';
import '@fontsource/manrope/700.css';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary.tsx';
import './index.css';
import './styles/luxury-glass.css';
import './styles/original-ui-compat.css';
import './styles/module-layouts.css';
import { registerPwa } from './utils/registerPwa';
import { bindPwaPromptListeners } from './utils/pwa';
import { getBrowserSaveStorage, initializeBrowserSaveStorage } from './engine/saveManager';
import { registerBuiltInCausalModules } from './engine/causal/builtinModules';

registerBuiltInCausalModules();
bindPwaPromptListeners();
registerPwa();

const rootElement = document.getElementById('root')!;
const root = createRoot(rootElement);
let appMounted = false;

const renderBootFailure = (message: string) => {
  if (appMounted) return;
  root.render(
    <div
      role="alert"
      style={{ backgroundColor: '#000000', color: '#FFFFFF' }}
      className="min-h-screen flex items-center justify-center px-6"
    >
      <div className="max-w-sm w-full border border-[#735D24] bg-[#101114] p-5 text-center space-y-3">
        <p className="text-xs uppercase tracking-[0.2em] text-[#D4AF37]">Beyond Vigintillion</p>
        <p className="text-sm font-medium text-[#FFFFFF]">Failed to initialize preview</p>
        <p className="text-xs text-[#A1A1AA] break-words">{message}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex min-h-10 items-center justify-center bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#000000]"
        >
          Reload Preview
        </button>
      </div>
    </div>
  );
};

window.addEventListener('error', (event) => {
  if (!appMounted && event.message) {
    renderBootFailure(event.message);
  }
});

window.addEventListener('unhandledrejection', (event) => {
  if (!appMounted) {
    const reason = event.reason instanceof Error ? event.reason.message : String(event.reason ?? 'Unexpected boot rejection.');
    renderBootFailure(reason);
  }
});

root.render(
  <div
    className="bv-boot-splash"
    role="status"
    aria-live="polite"
    aria-busy="true"
  >
    <p className="bv-boot-text">
      Loading application
      <span className="bv-boot-dots" aria-hidden="true">
        <span className="bv-dot bv-dot-1">.</span>
        <span className="bv-dot bv-dot-2">.</span>
        <span className="bv-dot bv-dot-3">.</span>
      </span>
    </p>
  </div>
);

const mountApp = (initialLoadOverride?: Awaited<ReturnType<typeof initializeBrowserSaveStorage>>['load']) => {
  if (appMounted) return;
  appMounted = true;
  root.render(
    <MotionConfig reducedMotion="user">
      <AppErrorBoundary>
        <App initialLoadOverride={initialLoadOverride} />
      </AppErrorBoundary>
    </MotionConfig>
  );
};

const STORAGE_BOOT_TIMEOUT_MS = 4000;
const storageBootstrapPromise = initializeBrowserSaveStorage(getBrowserSaveStorage());
const storageTimeoutPromise = new Promise<'timeout'>((resolve) => {
  window.setTimeout(() => resolve('timeout'), STORAGE_BOOT_TIMEOUT_MS);
});

void Promise.race([storageBootstrapPromise, storageTimeoutPromise])
  .then((result) => {
    if (result === 'timeout') {
      // Fall back to localStorage path immediately so mobile WebViews with stalled IndexedDB never hang.
      mountApp();
      return;
    }
    mountApp(result.load);
  })
  .catch(() => {
    // The legacy localStorage path remains available if IndexedDB cannot be opened.
    mountApp();
  });
