import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildAdsterraAtOptions,
  buildScriptDedupeKey,
  DEFAULT_AD_CONFIG,
  deriveMonetizationStatus,
  isAllowedAdPlacement,
  isSafeAdScriptUrl,
  mergeAdConfigs,
  resolveEffectiveSlotDimensions,
  resolveResponsiveAdTarget,
  sanitizeAdConfig,
  type AdPlacementId,
  type AdProviderProfile,
  type AdScriptRuntimeState,
} from '../config/adConfig';
import { fetchPublicAdConfig } from '../services/apiClient';

/**
 * ============================================================================
 * OFFICIAL ADVERTISING CONFIGURATION (ADSTERRA OR MONETAG)
 * ============================================================================
 *
 * INSTRUCTIONS FOR THE PUBLISHER (Sajid Khan / WorldsLanguages.com):
 *
 * Option 1 — Configure WITHOUT rebuilding the website (Recommended):
 *   Set environment variables in your server hosting dashboard or `.env`:
 *     AD_PROVIDER="adsterra"   (or "monetag", or "none")
 *     AD_WEBSITE_APPROVED="true"
 *     AD_FORMAT="responsive_banner"
 *     ADSTERRA_ZONE_ID="YOUR_OFFICIAL_32_CHAR_KEY"
 *     ADSTERRA_SCRIPT_URL="https://YOUR-ADSTERRA-DOMAIN/YOUR_KEY/invoke.js"
 *   (or MONETAG_PUBLISHER_ID / MONETAG_ZONE_ID / MONETAG_SCRIPT_URL)
 *
 * Option 2 — Paste your official settings directly below:
 *   1. Choose provider: 'adsterra' or 'monetag' (never enable both in one slot).
 *   2. Paste your official Publisher ID (if supplied), Zone ID / Key, and official HTTPS Script URL.
 *   3. Use ONLY standard banner / native banner formats (NO pop-unders, redirects, or vignettes).
 *   4. Set websiteApproved: true ONLY after your domain is officially approved by the network.
 *
 * SECURITY & POLICY NOTE:
 *   - Do NOT paste untrusted URLs or adult/gambling/auto-audio formats.
 *   - Only HTTPS official scripts are permitted.
 * ============================================================================
 */
export const OFFICIAL_AD_CONFIG: AdProviderProfile = {
  // Choose: 'none' | 'adsterra' | 'monetag'
  provider: 'none',

  // Optional Publisher / Account ID from your network dashboard
  publisherId: '',

  // PASTE YOUR OFFICIAL ADSTERRA KEY OR MONETAG ZONE ID HERE:
  zoneId: '',

  // Optional: Separate Adsterra 320x50 mobile banner key (for <640px mobile viewports)
  mobileZoneId: '',

  // PASTE YOUR OFFICIAL HTTPS SCRIPT URL HERE:
  // Adsterra example format: "https://<official-domain>/<key>/invoke.js"
  // Monetag example format:  "https://<official-domain>/<path>/tag.min.js"
  scriptUrl: '',

  // Optional: Separate Adsterra 320x50 mobile invoke.js HTTPS URL
  mobileScriptUrl: '',

  // Optional: Required ONLY for Adsterra Native Banner (<div id="container-...">)
  containerId: '',

  // Safe non-intrusive display formats only:
  // 'responsive_banner' | 'leaderboard_728x90' | 'mobile_banner_320x50' | 'banner_468x60' | 'native_banner'
  format: 'responsive_banner',

  // Set to true ONLY after Adsterra or Monetag approves WorldsLanguages.com
  websiteApproved: false,

  // Keep true for educational / minor-friendly ad categories only
  childSafeCategoriesOnly: true,
};

function readViteEnvAdConfig(): Partial<AdProviderProfile> {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {};
  return {
    provider: env.VITE_AD_PROVIDER as AdProviderProfile['provider'] | undefined,
    publisherId: env.VITE_AD_PUBLISHER_ID,
    zoneId: env.VITE_AD_ZONE_ID,
    mobileZoneId: env.VITE_AD_MOBILE_ZONE_ID,
    scriptUrl: env.VITE_AD_SCRIPT_URL,
    mobileScriptUrl: env.VITE_AD_MOBILE_SCRIPT_URL,
    containerId: env.VITE_AD_CONTAINER_ID,
    format: env.VITE_AD_FORMAT as AdProviderProfile['format'] | undefined,
    websiteApproved:
      typeof env.VITE_AD_WEBSITE_APPROVED === 'string'
        ? env.VITE_AD_WEBSITE_APPROVED.trim().toLowerCase() === 'true'
        : undefined,
  };
}

declare global {
  interface Window {
    atOptions?: {
      key: string;
      format: 'iframe';
      height: number;
      width: number;
      params: Record<string, unknown>;
    };
  }
}

/**
 * Module-level guards prevent duplicate script injection and infinite retry loops
 * across React re-renders, StrictMode double-mounts, and route transitions.
 */
const failedAdScriptKeys = new Set<string>();
const inflightScriptKeys = new Set<string>();
let adsterraSerialQueue: Promise<void> = Promise.resolve();

function enqueueAdsterraExecution(task: () => Promise<void>): Promise<void> {
  const next = adsterraSerialQueue.then(task, task);
  adsterraSerialQueue = next.catch(() => undefined);
  return next;
}

export function resetAdScriptRegistriesForTesting(): void {
  failedAdScriptKeys.clear();
  inflightScriptKeys.clear();
  adsterraSerialQueue = Promise.resolve();
}

export interface AdBannerProps {
  placement: AdPlacementId | string;
  configOverride?: Partial<AdProviderProfile> | null;
  disabled?: boolean;
}

export function AdBanner({ placement, configOverride, disabled = false }: AdBannerProps) {
  const [serverConfig, setServerConfig] = useState<AdProviderProfile | null>(null);
  const [runtimeState, setRuntimeState] = useState<AdScriptRuntimeState>('idle');
  const [isVisibleNearViewport, setIsVisibleNearViewport] = useState(false);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );

  const rootRef = useRef<HTMLElement | null>(null);
  const slotContainerRef = useRef<HTMLDivElement | null>(null);

  const placementAllowed = !disabled && isAllowedAdPlacement(placement);

  // Track responsive breakpoint changes cleanly for 728x90 desktop vs 320x50 mobile
  useEffect(() => {
    if (!placementAllowed || typeof window === 'undefined') return;
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, [placementAllowed]);

  // Fetch optional runtime configuration from server (enables switching provider without rebuilding)
  useEffect(() => {
    if (!placementAllowed || configOverride) return;
    let cancelled = false;
    void fetchPublicAdConfig().then((cfg) => {
      if (!cancelled && cfg) {
        setServerConfig(cfg);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [placementAllowed, configOverride]);

  const effectiveConfig = useMemo<AdProviderProfile>(() => {
    if (configOverride) {
      return sanitizeAdConfig({ ...DEFAULT_AD_CONFIG, ...configOverride });
    }
    return mergeAdConfigs(OFFICIAL_AD_CONFIG, readViteEnvAdConfig(), serverConfig);
  }, [configOverride, serverConfig]);

  const dimensions = useMemo(
    () => resolveEffectiveSlotDimensions(effectiveConfig.format, viewportWidth),
    [effectiveConfig.format, viewportWidth]
  );

  const activeTarget = useMemo(
    () => resolveResponsiveAdTarget(effectiveConfig, viewportWidth),
    [effectiveConfig, viewportWidth]
  );

  const status = useMemo(
    () => deriveMonetizationStatus(effectiveConfig, placement, runtimeState),
    [effectiveConfig, placement, runtimeState]
  );

  const scriptDedupeKey = useMemo(
    () =>
      buildScriptDedupeKey(
        effectiveConfig.provider,
        activeTarget.zoneId,
        activeTarget.scriptUrl
      ),
    [effectiveConfig.provider, activeTarget.zoneId, activeTarget.scriptUrl]
  );

  // Lazy-load observer: do not inject external ad scripts until footer slot nears viewport
  useEffect(() => {
    if (!placementAllowed || !status.readyToServe) return;
    const el = rootRef.current;
    if (!el) return;

    if (typeof IntersectionObserver === 'undefined') {
      setIsVisibleNearViewport(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsVisibleNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [placementAllowed, status.readyToServe]);

  // Reset runtime state only when the configured provider/script key changes
  useEffect(() => {
    if (!status.readyToServe) {
      setRuntimeState('idle');
    } else if (failedAdScriptKeys.has(scriptDedupeKey)) {
      setRuntimeState('failed');
    } else {
      setRuntimeState('idle');
    }
  }, [status.readyToServe, scriptDedupeKey]);

  // Inject official Adsterra or Monetag script safely inside the dedicated slot container
  useEffect(() => {
    if (!placementAllowed || !status.readyToServe || !isVisibleNearViewport) return;
    const container = slotContainerRef.current;
    if (!container) return;

    if (!isSafeAdScriptUrl(activeTarget.scriptUrl) || !activeTarget.zoneId) {
      return;
    }

    // Never retry blocked/failed scripts in an endless loop
    if (failedAdScriptKeys.has(scriptDedupeKey)) {
      setRuntimeState('failed');
      return;
    }

    // Prevent duplicate ads inside the same container across React re-renders
    if (container.dataset.adInitializedKey === scriptDedupeKey) {
      return;
    }

    // Prevent duplicate global script tags for the exact same provider + script URL
    if (
      inflightScriptKeys.has(scriptDedupeKey) ||
      document.querySelector(`script[data-wl-ad-key="${CSS.escape(scriptDedupeKey)}"]`)
    ) {
      return;
    }

    let cancelled = false;
    let timeoutId: number | null = null;
    let domObserver: MutationObserver | null = null;

    container.dataset.adInitializedKey = scriptDedupeKey;
    container.replaceChildren();
    setRuntimeState('loading');

    const loadIntoContainer = async () => {
      if (cancelled) return;
      inflightScriptKeys.add(scriptDedupeKey);

      const finishSuccess = () => {
        inflightScriptKeys.delete(scriptDedupeKey);
        if (timeoutId !== null) {
          window.clearTimeout(timeoutId);
          timeoutId = null;
        }
        domObserver?.disconnect();
        domObserver = null;
        if (!cancelled) {
          setRuntimeState('loaded');
        }
      };

      const finishFailure = () => {
        inflightScriptKeys.delete(scriptDedupeKey);
        failedAdScriptKeys.add(scriptDedupeKey);
        if (timeoutId !== null) {
          window.clearTimeout(timeoutId);
          timeoutId = null;
        }
        domObserver?.disconnect();
        domObserver = null;
        if (!cancelled) {
          setRuntimeState('failed');
        }
      };

      try {
        if (effectiveConfig.provider === 'adsterra') {
          if (effectiveConfig.format === 'native_banner' && activeTarget.containerId) {
            const nativeTarget = document.createElement('div');
            nativeTarget.id = activeTarget.containerId;
            container.appendChild(nativeTarget);
          } else {
            window.atOptions = buildAdsterraAtOptions(
              activeTarget.zoneId,
              dimensions.width,
              dimensions.height
            );
          }
        }

        const script = document.createElement('script');
        script.type = 'text/javascript';
        script.async = true;
        script.setAttribute('data-cfasync', 'false');
        script.setAttribute('data-wl-ad-key', scriptDedupeKey);
        script.setAttribute('data-wl-ad-provider', effectiveConfig.provider);
        script.src = activeTarget.scriptUrl;

        if (effectiveConfig.provider === 'monetag') {
          script.setAttribute('data-zone', activeTarget.zoneId);
        }

        // Observe container for real ad DOM nodes (iframe, ins, img, a) injected by the script
        const hasRenderedAdNode = () =>
          Boolean(container.querySelector('iframe, ins, img, a, div[id^="container-"] > *'));

        if (typeof MutationObserver !== 'undefined') {
          domObserver = new MutationObserver(() => {
            if (hasRenderedAdNode()) {
              finishSuccess();
            }
          });
          domObserver.observe(container, { childList: true, subtree: true });
        }

        await new Promise<void>((resolve) => {
          timeoutId = window.setTimeout(() => {
            if (hasRenderedAdNode()) {
              finishSuccess();
            } else {
              finishFailure();
            }
            resolve();
          }, 9_000);

          script.onload = () => {
            // Allow synchronous post-onload DOM injection a tick to mount before checking
            window.setTimeout(() => {
              if (cancelled) {
                resolve();
                return;
              }
              if (hasRenderedAdNode() || effectiveConfig.provider === 'monetag') {
                finishSuccess();
                resolve();
              }
            }, 150);
          };

          script.onerror = () => {
            finishFailure();
            resolve();
          };

          container.appendChild(script);
        });
      } catch {
        finishFailure();
      }
    };

    if (effectiveConfig.provider === 'adsterra') {
      void enqueueAdsterraExecution(loadIntoContainer);
    } else {
      void loadIntoContainer();
    }

    return () => {
      cancelled = true;
      inflightScriptKeys.delete(scriptDedupeKey);
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
      domObserver?.disconnect();
      delete container.dataset.adInitializedKey;
      container.replaceChildren();
    };
  }, [
    placementAllowed,
    status.readyToServe,
    isVisibleNearViewport,
    effectiveConfig.provider,
    effectiveConfig.format,
    activeTarget.scriptUrl,
    activeTarget.zoneId,
    activeTarget.containerId,
    dimensions.width,
    dimensions.height,
    scriptDedupeKey,
  ]);

  if (!placementAllowed) {
    return null;
  }

  return (
    <aside
      ref={rootRef}
      aria-label="Advertisement"
      data-testid="ad-banner"
      data-ad-placement={placement}
      data-ad-provider={effectiveConfig.provider}
      data-ad-phase={status.phase}
      data-component-installed={String(status.componentInstalled)}
      data-provider-configured={String(status.providerConfigured)}
      data-website-approved={String(status.websiteApproved)}
      data-ad-zone-configured={String(status.adZoneConfigured)}
      data-ad-loaded={String(status.adLoaded)}
      className={`w-full max-w-full overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 dark:border-slate-800 dark:bg-slate-900/40 max-h-[60px] sm:max-h-[90px] ${
        status.adLoaded ? 'py-0' : 'py-1.5 sm:py-2'
      }`}
    >
      <div className="flex h-full max-h-[60px] w-full flex-col items-center justify-center gap-0 sm:max-h-[90px] sm:flex-row sm:justify-between sm:gap-3">
        <span className="shrink-0 text-[9px] leading-[10px] font-medium tracking-wide text-slate-400 sm:text-[10px] sm:leading-none dark:text-slate-500">
          Advertisement
        </span>

        {/* Official network script mounts inside this bounded, non-overlapping container */}
        <div className="relative flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden">
          <div
            ref={slotContainerRef}
            data-testid="ad-banner-slot"
            className={
              status.readyToServe && status.phase !== 'unavailable'
                ? 'flex w-full items-center justify-center overflow-hidden max-h-[50px] sm:max-h-[90px]'
                : 'hidden'
            }
          />

          {!status.adLoaded && (
            <p
              data-testid="ad-banner-status"
              className={`truncate text-center text-[11px] leading-tight text-slate-500 dark:text-slate-400 ${
                status.phase === 'loading' ? 'sr-only' : ''
              }`}
            >
              {status.statusText}
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
