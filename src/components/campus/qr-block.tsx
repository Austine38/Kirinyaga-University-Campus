import { useEffect, useState } from "react";

export function QrBlock({ value, caption }: { value: string; caption: string }) {
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    void import("qrcode").then(async (mod) => {
      const svgText = await mod.toString(value, {
        type: "svg",
        margin: 1,
        errorCorrectionLevel: "M",
        color: { dark: "#1C1D1A", light: "#00000000" },
      });
      if (!cancel) {
        setSvg(svgText.replace(/<\?xml[^?]*\?>/g, "").replace(/<!DOCTYPE[^>]*>/g, ""));
      }
    });
    return () => {
      cancel = true;
    };
  }, [value]);

  return (
    <div className="w-full max-w-56">
      <div className="qr-frame rounded-lg border border-line bg-elevated p-3" role="img" aria-label={caption}>
        {svg ? (
          <div dangerouslySetInnerHTML={{ __html: svg }} />
        ) : (
          <div className="grid aspect-square place-items-center text-sm text-muted">Preparing code</div>
        )}
      </div>
    </div>
  );
}
