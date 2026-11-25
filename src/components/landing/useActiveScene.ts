import { useCallback, useEffect, useRef, useState } from "react";

export function useActiveScene(count: number): {
  activeIndex: number;
  registerScene: (index: number) => (el: HTMLElement | null) => void;
} {
  const [activeIndex, setActiveIndex] = useState(0);
  const elementsRef = useRef<Map<number, HTMLElement>>(new Map());
  const ratiosRef = useRef<Map<number, number>>(new Map());
  const observerRef = useRef<IntersectionObserver | null>(null);
  const callbacksRef = useRef<Map<number, (el: HTMLElement | null) => void>>(
    new Map()
  );

  const registerScene = useCallback((index: number) => {
    const existing = callbacksRef.current.get(index);
    if (existing) return existing;

    const cb = (el: HTMLElement | null) => {
      const prevEl = elementsRef.current.get(index);
      if (prevEl && prevEl !== el) {
        observerRef.current?.unobserve?.(prevEl);
      }
      if (el) {
        el.setAttribute("data-scene-index", String(index));
        elementsRef.current.set(index, el);
        observerRef.current?.observe(el);
      } else {
        elementsRef.current.delete(index);
        ratiosRef.current.delete(index);
      }
    };
    callbacksRef.current.set(index, cb);
    return cb;
  }, []);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.IntersectionObserver !== "function"
    ) {
      return;
    }

    const observer = new window.IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const raw = entry.target.getAttribute("data-scene-index");
          const idx = raw !== null ? Number(raw) : -1;
          if (idx >= 0 && idx < count) {
            ratiosRef.current.set(
              idx,
              entry.isIntersecting ? entry.intersectionRatio : 0
            );
          }
        }

        let bestIdx = -1;
        let bestRatio = 0;
        for (const [idx, ratio] of ratiosRef.current.entries()) {
          if (idx >= 0 && idx < count && ratio > bestRatio) {
            bestRatio = ratio;
            bestIdx = idx;
          }
        }
        if (bestIdx >= 0) {
          setActiveIndex(bestIdx);
        }
      },
      { threshold: [0, 0.35, 0.55, 0.75] }
    );

    observerRef.current = observer;
    elementsRef.current.forEach((el) => observer.observe(el));
    return () => {
      observer.disconnect();
      observerRef.current = null;
    };
  }, [count]);

  return { activeIndex, registerScene };
}
