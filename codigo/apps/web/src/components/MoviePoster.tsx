"use client";

import { useState } from "react";
import Image from "next/image";

type MoviePosterProps = {
  src?: string;
  alt: string;
  width: number;
  height: number;
  sizes?: string;
  priority?: boolean;
  className?: string;
  fallbackLabel?: string;
};

export function MoviePoster({
  src,
  alt,
  width,
  height,
  sizes,
  priority,
  className,
  fallbackLabel = "Póster no disponible",
}: MoviePosterProps) {
  const [failed, setFailed] = useState(false);

  const shellClassName = ["movie-poster", className].filter(Boolean).join(" ");

  if (!src || failed) {
    return (
      <div className={shellClassName} aria-hidden="true">
        <div className="poster-fallback" style={{ position: "relative", width: "100%", height: "100%" }}>
          <Image
            src="/capi_movie.png"
            alt={fallbackLabel}
            fill
            style={{ objectFit: "cover" }}
            unoptimized
          />
        </div>
      </div>
    );
  }

  return (
    <div className={shellClassName}>
      <Image
        src={src}
        alt={alt}
        width={width}
        height={height}
        sizes={sizes}
        priority={priority}
        unoptimized
        onError={() => setFailed(true)}
      />
    </div>
  );
}
