import React from "react";

export const AdBanner: React.FC = () => {
  const zoneKey = "194ee71c3b97dde12ba6951bd58c4b0a";
  const scriptSrc = ["https://bauval.org", "22", zoneKey].join("/");

  const adHtml = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;display:flex;justify-content:center;align-items:center;background:transparent;overflow:hidden;">
  <script type="text/javascript">
    atOptions = {
      'key' : '${zoneKey}',
      'format' : 'iframe',
      'height' : 90,
      'width' : 728,
      'params' : {}
    };
  </script>
  <script type="text/javascript" data-cfasync="false" src="${scriptSrc}"></script>
</body>
</html>`;

  return (
    <div className="w-full flex flex-col items-center justify-center my-4 px-2">
      <span className="text-[10px] uppercase tracking-wider text-slate-400 mb-1">
        Advertisement
      </span>
      <div className="w-full max-w-[728px] h-[90px] overflow-hidden flex items-center justify-center rounded-lg">
        <iframe
          title="Advertisement"
          srcDoc={adHtml}
          width="728"
          height="90"
          scrolling="no"
          frameBorder="0"
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-same-origin"
          style={{ border: "none", overflow: "hidden", width: "728px", height: "90px" }}
        />
      </div>
    </div>
  );
};

export default AdBanner;
