import React, { useEffect, useRef } from "react";

export const AdBanner: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.innerHTML = "";

    const zoneKey = "194ee71c3b97dde12ba6951bd58c4b0a";
    const scriptUrl = ["https://bauval.org", "22", zoneKey].join("/");

    (window as unknown as Record<string, unknown>).atOptions = {
      key: zoneKey,
      format: "iframe",
      height: 90,
      width: 728,
      params: {},
    };

    const s = document.createElement("script");
    s.type = "text/javascript";
    s.async = true;
    s.setAttribute("data-cfasync", "false");
    s.src = scriptUrl;
    el.appendChild(s);
  }, []);

  return (
    <div className="w-full flex flex-col items-center justify-center my-4 px-2">
      <span className="text-[10px] uppercase tracking-wider text-slate-400 mb-1">
        Advertisement
      </span>
      <div
        ref={containerRef}
        className="w-full max-w-[728px] min-h-[90px] flex items-center justify-center overflow-hidden"
      />
    </div>
  );
};

export default AdBanner;
