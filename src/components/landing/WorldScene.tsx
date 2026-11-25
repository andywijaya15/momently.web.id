import React from "react";
import { getAssetMeta } from "../../lib/assets";
import type { AttireStyle, CompanionPetKey, VenueBgKey } from "../../types";

export interface WorldSceneProps {
  venue: VenueBgKey;
  attire: AttireStyle;
  pet: CompanionPetKey;
  active?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export const WorldScene: React.FC<WorldSceneProps> = ({
  venue,
  attire,
  pet,
  active = true,
  className = "",
  children,
}) => {
  const bgUrl = getAssetMeta(venue).png;
  const styleKey = attire === "modern" ? "modern" : "adat";
  const groomUrl = getAssetMeta(`groom_${styleKey}_walk_down`).png;
  const brideUrl = getAssetMeta(`bride_${styleKey}_walk_down`).png;
  const petUrl = getAssetMeta(pet || "pet_bunny_ringbearer").png;

  return (
    <section
      className={`world-scene ${active ? "world-scene-active" : ""} ${className}`.trim()}
      data-venue={venue}
    >
      <div className="world-scene-stage-wrap" aria-hidden="true">
        <div
          className="world-scene-stage"
          style={{ backgroundImage: `url(${bgUrl})` }}
        >
          <img
            src={groomUrl}
            alt=""
            className="world-sprite world-sprite-groom"
          />
          <img
            src={brideUrl}
            alt=""
            className="world-sprite world-sprite-bride"
          />
          <img
            src={petUrl}
            alt=""
            className="world-sprite world-sprite-pet"
          />
        </div>
      </div>
      <div className="world-scene-vignette" aria-hidden="true" />
      <div className="world-scene-overlay">{children}</div>
    </section>
  );
};
