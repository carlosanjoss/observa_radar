"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

export default function RouteFocus() {
  const path = usePathname();
  const previousPath = useRef(path);

  useEffect(() => {
    if (path === previousPath.current) return;
    previousPath.current = path;

    let frame = 0;
    const observer = new MutationObserver(scheduleFocus);

    function scheduleFocus() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const main = document.getElementById("main-content");
        if (main?.dataset.route !== path || main.closest("[inert]")) return;
        observer.disconnect();
        main.focus({ preventScroll: true });
      });
    }

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["inert", "data-route"],
    });
    scheduleFocus();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [path]);

  return null;
}
