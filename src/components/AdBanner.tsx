
import React, { useEffect, useRef } from "react";

declare global {
  interface Window {
    atOptions?: {
      key: string;
      format: string;
      height: number;
      width: number;
      params: Record<string, unknown>;
    };
  }
}

interface AdBannerProps {
  show?: boolean;
  placement?: string;
}

const AD_KEY = "194ee71c3b97dde12ba6951bd58c4b0a";

const AD_SCRIPT_URL =
  "https://bauval.org/22/194ee71c3b97dde12ba6951bd58c4b0a";

const AdBanner: React.FC<AdBannerProps> = ({
  show = true,
  placement = "global",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const scriptRef = useRef<HTMLScriptElement | null>(null);

  useEffect(() => {
    if (!show) return;

    const container = containerRef.current;

    if (!container) return;

    // Prevent duplicate loading during React StrictMode effect checks.
    if (scriptRef.current) return;

    // Exact Adsterra configuration.
    window.atOptions = {
      key: AD_KEY,
      format: "iframe",
      height: 90,
      width: 728,
      params: {},
    };

    // Create the Adsterra script.
    const script = document.createElement("script");

    script.type = "text/javascript";
    script.async = true;
    script.setAttribute("data-cfasync", "false");
    script.src = AD_SCRIPT_URL;

    script.onload = () => {
      console.info("Adsterra banner script loaded.");
    };

    script.onerror = () => {
      console.error(
        "Adsterra banner failed to load. Check the ad network, website approval, or browser blocking."
      );

      script.remove();
      scriptRef.current = null;
      container.dataset.adLoaded = "false";
    };

    scriptRef.current = script;
    container.dataset.adLoaded = "true";

    // Insert the script inside the advertisement container.
    container.appendChild(script);

    // Do not remove a loading ad script during component cleanup.
    return () => {};
  }, [show]);

  if (!show) return null;

  return (
    <section
      aria-label="Advertisement"
      data-ad-placement={placement}
      className="w-full flex flex-col items-center justify-center gap-2 py-4 px-2"
    >
      <span className="text-[10px] font-medium uppercase tracking-widest text-slate-400">
        Advertisement
      </span>

      <div
        ref={containerRef}
        className="
          flex
          min-h-[90px]
          w-full
          max-w-[728px]
          items-center
          justify-center
          overflow-hidden
        "
        style={{ minHeight: "90px" }}
      />
    </section>
  );
};

export { AdBanner };
export default AdBanner;
