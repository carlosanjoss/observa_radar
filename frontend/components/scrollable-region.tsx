"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export function ScrollableRegion({ className, label, children }: {
  className: string;
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);

  useEffect(() => {
    const region = ref.current;
    if (!region) return;

    const update = () => setOverflow(
      region.scrollWidth > region.clientWidth || region.scrollHeight > region.clientHeight,
    );
    const observer = new ResizeObserver(update);
    observer.observe(region);
    if (region.firstElementChild) observer.observe(region.firstElementChild);
    update();
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={className} data-scroll-region="" role={overflow ? "region" : undefined}
      aria-label={overflow ? label : undefined} tabIndex={overflow ? 0 : undefined}>
      {children}
    </div>
  );
}
