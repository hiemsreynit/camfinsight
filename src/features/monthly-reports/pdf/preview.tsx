"use client";

import { useEffect, useRef } from "react";
import { PAGE_HEIGHT, PAGE_WIDTH, normalize, type PageModel, type Rgb } from "./writer";

const css = (rgb: Rgb) => `rgb(${rgb.map((c) => Math.round(c * 255)).join(",")})`;

export function PdfPreview({ page, label, width = 340 }: { page: PageModel; label: string; width?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const height = Math.round((width * PAGE_HEIGHT) / PAGE_WIDTH);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const ratio = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    const scale = (width * ratio) / PAGE_WIDTH;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);
    ctx.textBaseline = "alphabetic";
    for (const op of page.ops) {
      if (op.k === "text") {
        ctx.fillStyle = css(op.color);
        ctx.font = `${op.bold ? "700 " : ""}${op.size}px Helvetica, Arial, sans-serif`;
        // `y` is the baseline, as in the file
        ctx.fillText(normalize(op.s), op.x, op.y);
      } else if (op.k === "line") {
        ctx.strokeStyle = css(op.color);
        ctx.lineWidth = op.w;
        ctx.beginPath();
        ctx.moveTo(op.x1, op.y1);
        ctx.lineTo(op.x2, op.y2);
        ctx.stroke();
      } else {
        if (op.fill) {
          ctx.fillStyle = css(op.fill);
          ctx.fillRect(op.x, op.y, op.w, op.h);
        }
        if (op.stroke) {
          ctx.strokeStyle = css(op.stroke);
          ctx.lineWidth = op.lw ?? 0.5;
          ctx.strokeRect(op.x, op.y, op.w, op.h);
        }
      }
    }
  }, [page, width, height]);
  return <canvas ref={ref} role="img" aria-label={label} data-slot="pdf-preview" style={{ width, height }} className="max-w-full rounded border bg-white shadow-xs" />;
}
