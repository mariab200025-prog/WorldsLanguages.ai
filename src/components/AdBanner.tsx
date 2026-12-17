
import React, { useEffect, useRef } from "react";

interface AdBannerProps {
  show?: boolean;
  placement?: string;
}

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

const AD_URL =
  "https://bauval.org/22/194ee71c3b97dde12ba6951bd58c4b0a";

export const AdBanner: React.FC<AdBannerProps> = ({
  show = true,
  placement = "global",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!show) return;

    const container = containerRef.current;
    if (!container) return;

    // Prevent duplicate script injection.
    if (container.dataset.initialized === "true") return;

    container.dataset.initialized = "true";

    // Original Adsterra settings.
    window.atOptions = {
      key: AD_KEY,
      format: "iframe",
      height: 90,
      width: 728,
      params: {},
    };

    // Load the original Adsterra script.
    const script = document.createElement("script");

    script.type = "text/javascript";
    script.async = true;
    script.setAttribute("data-cfasync", "false");
    script.src = AD_URL;

    script.onload = () => {
      console.info("Adsterra banner script loaded.");
    };

    script.onerror = () => {
      console.error(
        "Adsterra connection failed. Check the network and ad server."
      );

      container.dataset.initialized = "false";
    };

    container.appendChild(script);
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
        style={{
          minHeight: "90px",
          width: "100%",
        }}
      />
    </section>
  );
};

export default AdBanner;
