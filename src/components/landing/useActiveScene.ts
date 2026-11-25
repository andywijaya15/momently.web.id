import { useCallback, useEffect, useRef, useState } from "react";

export function useActiveScene(count: number): {
  activeIndex: number;
  registerScene: (index: number) => (el: HTMLElement | null) => void;
} {
  const [activeIndex, setActiveIndex] = useState(0);
  const elementsRef = useRef<Map<number, HTMLElement>>(new Map());

  const registerScene = useCallback(
    (index: number) => (el: HTMLElement | null) => {
      if (el) {
        el.setAttribute("data-scene-index", String(index));
        elementsRef.current.set(index, el);
      } else {
        elementsRef.current.delete(index);
      }
    },
    []
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.IntersectionObserver !== "function") {
      return;
    }

    const observer = new window.IntersectionObserver(
      (entries) => {
        let bestIdx = -1;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= bestRatio) {
            const raw = entry.target.getAttribute("data-scene-index");
            const idx = raw !== null ? Number(raw) : -1;
            if (idx >= 0 && idx < count) {
              bestRatio = entry.intersectionRatio;
              bestIdx = idx;
            }
          }
        }
        if (bestIdx >= 0) {
          setActiveIndex(bestIdx);
        }
      },
      { threshold: [0.35, 0.55, 0.75] }
    );

    elementsRef.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [count]);

  return { activeIndex, registerScene };
}
