"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A box to sign in with a finger or mouse. Gives back a PNG (as a data URL), or ""
 * when cleared. Kept small so it saves quickly on a phone connection.
 */
export function SignaturePad({ label, onChange }: { label: string; onChange: (png: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [signed, setSigned] = useState(false);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    c.width = c.offsetWidth * ratio;
    c.height = c.offsetHeight * ratio;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1f1b3a";
  }, []);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const finish = () => {
    if (!drawing.current) return;
    drawing.current = false;
    const c = canvas.current;
    if (c) onChange(c.toDataURL("image/png"));
  };

  const clear = () => {
    const c = canvas.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    setSigned(false);
    onChange("");
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="font-semibold text-brand-900">{label}</span>
        {signed && (
          <button type="button" onClick={clear} className="min-h-10 px-2 text-sm font-semibold text-brand-700 underline">
            Clear
          </button>
        )}
      </div>
      <canvas
        ref={canvas}
        aria-label={label}
        className="mt-1 h-36 w-full touch-none rounded-xl border-2 border-dashed border-brand-200 bg-white"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const ctx = canvas.current?.getContext("2d");
          if (!ctx) return;
          const p = point(e);
          drawing.current = true;
          setSigned(true);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + 0.1, p.y + 0.1);
          ctx.stroke();
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const ctx = canvas.current?.getContext("2d");
          const p = point(e);
          ctx?.lineTo(p.x, p.y);
          ctx?.stroke();
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
        onPointerLeave={finish}
      />
      {!signed && <p className="mt-1 text-sm text-muted">Sign in the box with your finger.</p>}
    </div>
  );
}
