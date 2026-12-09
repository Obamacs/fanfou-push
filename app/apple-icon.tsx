import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(145deg, #241916 0%, #140d0b 100%)",
          position: "relative",
        }}
      >
        {/* Subtle champagne inner border */}
        <div
          style={{
            position: "absolute",
            inset: 14,
            borderRadius: 34,
            border: "1.5px solid rgba(235, 206, 190, 0.28)",
            display: "flex",
          }}
        />
        {/* Luxury editorial dinner plate & vermilion seal emblem */}
        <svg width="112" height="112" viewBox="0 0 112 112" fill="none">
          {/* Outer warm plate ring */}
          <circle
            cx="56"
            cy="56"
            r="42"
            stroke="#F6E9E2"
            strokeWidth="2.5"
            strokeOpacity="0.92"
          />
          {/* Inner subtle ring */}
          <circle
            cx="56"
            cy="56"
            r="30"
            stroke="#E5C8BA"
            strokeWidth="1.2"
            strokeOpacity="0.45"
          />
          {/* 6 seats around the table */}
          <circle cx="56" cy="14" r="3.5" fill="#FF2442" />
          <circle cx="92.37" cy="35" r="3.5" fill="#F6E9E2" />
          <circle cx="92.37" cy="77" r="3.5" fill="#F6E9E2" />
          <circle cx="56" cy="98" r="3.5" fill="#FF7A59" />
          <circle cx="19.63" cy="77" r="3.5" fill="#F6E9E2" />
          <circle cx="19.63" cy="35" r="3.5" fill="#F6E9E2" />
          {/* Center crimson lacquer disc */}
          <circle cx="56" cy="56" r="19" fill="#FF2442" />
          {/* Minimalist bowl & steam */}
          <path
            d="M46 57.5C46 63.02 50.48 67.5 56 67.5C61.52 67.5 66 63.02 66 57.5H46Z"
            fill="#FFF9F7"
          />
          <path
            d="M52 53C52 50.8 53.5 49.8 53.5 47.8"
            stroke="#FFF9F7"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M56 52C56 49.5 57.5 48.3 57.5 46"
            stroke="#FFF9F7"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M60 53C60 50.8 61.5 49.8 61.5 47.8"
            stroke="#FFF9F7"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </div>
    ),
    { ...size }
  );
}
