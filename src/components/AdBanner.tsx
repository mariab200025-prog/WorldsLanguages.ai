
import React, { useEffect, useRef } from "react";

interface AdBannerProps {
  show?: boolean;
  placement?: string;
}

const AD_KEY = "194ee71c3b97dde12ba6951bd58c4b0a";

const AD_SCRIPT_URL =
  "https://bauval.org/22/194ee71c3b97dde12ba6951bd58c4b0a";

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

const AdBanner: React.FC<AdBannerProps> = ({
  show = true,
  placement = "global",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!show) return;

    const container = containerRef.current;
    if (!container) return;

    // Do not load the same ad twice in this container.
    if (container.dataset.adLoaded === "true") return;

    container.dataset.adLoaded = "true";

    // Original Adsterra configuration.
    window.atOptions = {
      key: AD_KEY,
      format: "iframe",
      height: 90,
      width: 728,
      params: {},
    };

    // Create the external Adsterra script.
    const script = document.createElement("script");

    script.type = "text/javascript";
    script.async = true;
    script.setAttribute("data-cfasync", "false");
    script.src = AD_SCRIPT_URL;

    script.onload = () => {
      console.info("Adsterra script loaded successfully.");
    };

    script.onerror = () => {
      console.error("Adsterra script failed to load.");

      container.dataset.adLoaded = "false";
      script.remove();
    };

    // Insert the script into the banner container.
    container.appendChild(script);

    // Keep the script alive while the ad loads.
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
        className="flex min-h-[90px] w-full max-w-[728px] items-center justify-center overflow-hidden"
        style={{ minHeight: "90px" }}
      />
    </section>
  );
};

export { AdBanner };
export default AdBanner;
