"use client";

import { useState } from "react";
import type { Asset } from "@/types/workspace";

export function AssetArt({ asset }: { asset: Asset }) {
  const [failed, setFailed] = useState(false);

  if (asset.url && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={asset.url}
        alt={asset.alt || asset.name}
        className="size-full object-cover"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <svg
      role="img"
      aria-label={asset.alt || asset.name}
      className="size-full"
      viewBox="0 0 320 190"
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="320" height="190" fill={asset.color} />
      {asset.art === "mountains" ? (
        <>
          <circle cx="245" cy="44" r="23" fill="#f7f1df" />
          <path d="M0 142 73 44l60 63 67-32 120 80v35H0Z" fill="#8ba39e" />
          <path d="m0 185 105-82 64 40 47-27 104 51v23H0Z" fill="#557b76" />
          <path d="m0 183 77-19 108 26H0Z" fill="#345a59" />
        </>
      ) : asset.art === "pdf" ? (
        <>
          <rect x="121" y="40" width="77" height="108" rx="5" fill="#fff" />
          <path
            d="M136 65h44M136 77h44M136 89h32"
            stroke="#b6adce"
            strokeWidth="4"
          />
          <rect x="137" y="109" width="46" height="23" rx="4" fill="#8061c2" />
          <text
            x="160"
            y="125"
            textAnchor="middle"
            fill="white"
            fontFamily="sans-serif"
            fontSize="12"
          >
            PDF
          </text>
        </>
      ) : asset.art === "workspace" ? (
        <>
          <rect x="18" y="133" width="290" height="16" rx="3" fill="#ac9275" />
          <rect x="89" y="48" width="136" height="82" rx="6" fill="#888f88" />
          <rect x="95" y="53" width="124" height="69" fill="#eef0e4" />
          <path d="m139 133 9-10h25l9 10" fill="#777f79" />
          <rect x="245" y="102" width="24" height="30" rx="5" fill="#f4f1e8" />
          <path d="M250 102V73m7 25 10-31" stroke="#658774" strokeWidth="7" />
          <circle cx="54" cy="113" r="19" fill="#c4b392" />
        </>
      ) : (
        <>
          <ellipse cx="159" cy="162" rx="102" ry="11" fill="#736b62" fillOpacity=".13" />
          <path
            d="M65 159V86a55 55 0 0 1 110 0v73h-35V87a20 20 0 0 0-40 0v72Z"
            fill="#f9f7f1"
          />
          <circle cx="210" cy="123" r="39" fill="#b7a596" />
          <path d="M194 159V80h48v79" fill="#c5b7ad" />
          <ellipse cx="218" cy="80" rx="24" ry="8" fill="#ded2c8" />
        </>
      )}
    </svg>
  );
}
