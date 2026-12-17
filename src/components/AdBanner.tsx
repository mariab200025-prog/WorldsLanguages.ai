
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

const AD_KEY = "194ee71c3b97dde12ba6951bd58c4b0a";
const AD_SCRIPT_URL = `https://bauval.org/22/${AD_KEY}`;

export const AdBanner: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Avoid adding the same ad script more than once.
    if (container.dataset.adLoaded === "true") return;

    container.dataset.adLoaded = "true";

    window.atOptions = {
      key: AD_KEY,
      format: "iframe",
      height: 90,
      width: 728,
      params: {},
    };

    const script = document.createElement("script");
    script.type = "text/javascript";
    script.async = true;
    script.setAttribute("data-cfasync", "false");
    script.src = AD_SCRIPT_URL;

    script.onerror = () => {
      console.error("Advertisement script could not be loaded.");
      container.dataset.adLoaded = "false";
    };

    container.appendChild(script);

    return () => {
      // Do not remove the script while the ad is loading.
    };
  }, []);

  return (
    <section
      aria-label="Advertisement"
      className="w-full flex flex-col items-center justify-center gap-2 py-4 px-2"
    >
      <span className="text-[10px] font-medium uppercase tracking-widest text-slate-400">
        Advertisement
      </span>

      <div
        ref={containerRef}
        className="flex min-h-[90px] w-full max-w-[728px] items-center justify-center overflow-hidden"
      />
    </section>
  );
};

export default AdBanner;
