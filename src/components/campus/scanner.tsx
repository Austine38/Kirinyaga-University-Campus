import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/ui/modal";

export function Scanner({
  open,
  onOpenChange,
  onData,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onData: (raw: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onDataRef = useRef(onData);
  onDataRef.current = onData;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let stop = false;
    let stream: MediaStream | null = null;
    let raf = 0;
    setError(null);

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    const shutdown = () => {
      stop = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((track) => track.stop());
    };

    void (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("This browser has no camera. Type the code instead.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        if (stop || !videoRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const { default: jsQR } = await import("jsqr");
        let last = 0;
        const tick = (time: number) => {
          if (stop) return;
          raf = requestAnimationFrame(tick);
          if (time - last < 150 || !videoRef.current || !ctx) return;
          last = time;
          const width = videoRef.current.videoWidth;
          const height = videoRef.current.videoHeight;
          if (!width || !height) return;
          canvas.width = width;
          canvas.height = height;
          ctx.drawImage(videoRef.current, 0, 0, width, height);
          const image = ctx.getImageData(0, 0, width, height);
          const result = jsQR(image.data, width, height, { inversionAttempts: "dontInvert" });
          if (result?.data) {
            onDataRef.current(result.data);
            onOpenChange(false);
          }
        };
        raf = requestAnimationFrame(tick);
      } catch {
        if (!stop) setError("Camera is blocked here. Type the code instead.");
      }
    })();

    return shutdown;
    // Restart only when the dialog opens or closes. The callback is read from a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Camera" description="Point at a lectern code or a student pass.">
      <div className="overflow-hidden rounded-lg bg-ink">
        <video ref={videoRef} className="aspect-video w-full object-cover" muted playsInline />
      </div>
      {error ? (
        <p className="mt-3 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : (
        <p className="mt-3 text-sm text-muted">Hold the code steady inside the frame.</p>
      )}
    </Modal>
  );
}
