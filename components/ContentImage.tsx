"use client";

import { ReactNode, useEffect, useState } from "react";

export default function ContentImage({
  src,
  alt,
  className,
  fallback = null,
  width = 50,
  height = 64,
}: {
  src: string | null;
  alt: string;
  className: string;
  fallback?: ReactNode;
  width?: number;
  height?: number;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) return <>{fallback}</>;

  return (
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

                