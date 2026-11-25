import React, { useEffect, useState } from "react";
import { getAssetMeta } from "../../lib/assets";

export interface RpgDialogBoxProps {
  speaker: string;
  text: string;
  speedMs?: number;
  asHeading?: boolean;
  children?: React.ReactNode;
}

function isReducedMotionPreferred(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return Boolean(window.matchMedia("(prefers-reduced-motion: reduce)")?.matches);
}

export const RpgDialogBox: React.FC<RpgDialogBoxProps> = ({
  speaker,
  text,
  speedMs = 28,
  asHeading = false,
  children,
}) => {
  const [charCount, setCharCount] = useState<number>(() =>
    isReducedMotionPreferred() ? text.length : 1
  );

  useEffect(() => {
    if (isReducedMotionPreferred() || speedMs <= 0) {
      setCharCount(text.length);
      return;
    }
    setCharCount(1);
    const timer = window.setInterval(() => {
      setCharCount((prev) => {
        if (prev >= text.length) {
          window.clearInterval(timer);
          return text.length;
        }
        return prev + 1;
      });
    }, speedMs);

    return () => window.clearInterval(timer);
  }, [text, speedMs]);

  const displayedText = isReducedMotionPreferred()
    ? text
    : text.slice(0, charCount);

  return (
    <div className="rpg-dialog-box">
      <div className="rpg-dialog-header">
        <span className="rpg-dialog-speaker">{speaker}</span>
        <img
          src={getAssetMeta("arrow_next").png}
          alt=""
          className="rpg-dialog-arrow"
        />
      </div>
      {asHeading ? (
        <h1 className="sr-only">{text}</h1>
      ) : (
        <span className="sr-only">{text}</span>
      )}
      <p aria-hidden="true" className="rpg-dialog-typed">
        {displayedText}
      </p>
      {children && <div className="rpg-dialog-actions">{children}</div>}
    </div>
  );
};
