// Dynamic OG image for portfolio detail pages.
// Uses Next.js ImageResponse to generate images on-the-fly.

import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";

export const runtime = "edge";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const title = (searchParams.get("title") || "Portfolio inspiration gallery").slice(0, 120);
  const creator = searchParams.get("creator")?.slice(0, 70);
  const role = searchParams.get("role")?.slice(0, 70);
  const subtitle = creator && role ? "Reference by " + creator + ", " + role : "Explore attributed portfolio references.";

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#0a0a0a",
          fontFamily: "Geist, system-ui, sans-serif",
        }}
      >
        {/* Background pattern */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundImage:
              "radial-gradient(circle at 25% 25%, #1a1a2e 0%, transparent 50%), radial-gradient(circle at 75% 75%, #16213e 0%, transparent 50%)",
          }}
        />

        {/* Content */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "40px",
            textAlign: "center",
            position: "relative",
          }}
        >
          {/* Logo */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              marginBottom: "40px",
            }}
          >
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "8px",
                background: "linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <span style={{ color: "white", fontSize: "20px", fontWeight: "bold" }}>F</span>
            </div>
            <span style={{ color: "white", fontSize: "24px", fontWeight: "600" }}>FolioMuse</span>
          </div>

          {/* Title */}
          <h1
            style={{
              color: "white",
              fontSize: "48px",
              fontWeight: "700",
              lineHeight: "1.2",
              marginBottom: "16px",
              maxWidth: "800px",
            }}
          >
            {title}
          </h1>

          {/* Creator & Role */}
          <p
            style={{
              color: "#a1a1aa",
              fontSize: "24px",
              marginBottom: "24px",
            }}
          >
            {subtitle}
          </p>
          <div style={{ display: "flex", padding: "12px 24px", borderRadius: "9999px", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.2)", color: "#c4b5fd", fontSize: "16px" }}>
            {creator && role ? "Portfolio reference" : "Design inspiration"}
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            position: "absolute",
            bottom: "40px",
            display: "flex",
            alignItems: "center",
            gap: "8px",
            color: "#71717a",
            fontSize: "16px",
          }}
        >
          foliomuse.attafii.dev
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    },
  );
}
