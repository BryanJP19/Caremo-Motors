"use client";

import { useState } from "react";
import { Car } from "lucide-react";

export function Gallery({ images, alt }: { images: string[]; alt: string }) {
  const [i, setI] = useState(0);
  if (images.length === 0) {
    return (
      <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-[var(--radius-panel)] bg-steel-100 text-muted">
        <Car className="size-10" aria-hidden /> Fotos próximamente
      </div>
    );
  }
  return (
    <div>
      {/* eslint-disable-next-line @next/next/no-img-element -- archivos servidos por /api/files */}
      <img src={images[i]} alt={`${alt}, foto ${i + 1} de ${images.length}`} className="aspect-[4/3] w-full rounded-[var(--radius-panel)] bg-steel-100 object-cover" />
      {images.length > 1 && (
        <div className="mt-2 grid grid-cols-5 gap-2 sm:grid-cols-6">
          {images.map((src, n) => (
            <button key={src} type="button" onClick={() => setI(n)} aria-label={`Ver foto ${n + 1}`} aria-current={n === i}
              className={`overflow-hidden rounded-[var(--radius-ctl)] ring-2 ${n === i ? "ring-brand" : "ring-transparent hover:ring-steel"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="aspect-[4/3] w-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
