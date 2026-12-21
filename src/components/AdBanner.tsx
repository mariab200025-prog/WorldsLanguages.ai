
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

const AD_KEY = "e397f421922f7c88a9daa76380ea6307";

const AD_URL =
  "https://bauval.org/22/e397f421922f7c88a9daa76380ea6307";

export const AdBanner: React.FC<AdBannerProps> = ({
  show = true,
  placement = "home-bottom",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!show) return;

    const container = containerRef.current;
    if (!container) return;

    if (container.dataset.initialized === "true") return;

    container.dataset.initialized = "true";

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
    script.src = AD_URL;

    script.onload = () => {
      console.info("Adsterra 728x90 banner script loaded.");
    };

    script.onerror = () => {
      console.error(
        "Adsterra banner failed to load. Check network or ad server."
      );

      container.dataset.initialized = "false";
    };

    container.appendChild(script);

    return () => {
      script.onload = null;
      script.onerror = null;
    };
  }, [show]);

  if (!show) return null;

  return (
    <section
      aria-label="Advertisement"
      data-ad-placement={placement}
      className="w-full flex justify-center items-center py-4 px-2"
    >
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
