import React, { useEffect, useRef } from "react";

export const AdBanner: React.FC = () => {
  const bannerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = bannerRef.current;
    if (!container || container.childNodes.length > 0) return;

    const zoneKey = "194ee71c3b97dde12ba6951bd58c4b0a";

    const configScript = document.createElement("script");
    configScript.type = "text/javascript";
    configScript.text = `
      window.atOptions = {
        'key' : '${zoneKey}',
        'format' : 'iframe',
        'height' : 90,
        'width' : 728,
        'params' : {}
      };
    `;

    const invokeScript = document.createElement("script");
    invokeScript.type = "text/javascript";
    invokeScript.async = true;
    invokeScript.setAttribute("data-cfasync", "false");
    invokeScript.src = ["https://bauval.org", "22", zoneKey].join("/");

    container.appendChild(configScript);
    container.appendChild(invokeScript);
  }, []);

  return (
    <div className="w-full flex flex-col items-center justify-center my-4 px-2">
      <span className="text-[10px] uppercase tracking-wider text-slate-400 mb-1">
        Advertisement
      </span>
      <div
        ref={bannerRef}
        className="w-full max-w-[728px] min-h-[60px] max-h-[90px] overflow-hidden flex items-center justify-center rounded-lg"
      />
    </div>
  );
};

export default AdBanner;
