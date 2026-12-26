"use client";

import React, { useEffect, useState } from "react";
import {
  attemptChunkAutoRecovery,
  clearShellCachesAndReload,
  extractErrorMessage,
  isChunkSkewError,
} from "@/lib/chunkRecovery";

/**
 * Root-level fallback replacing Next.js's default black "Application error" screen.
 * Uses self-contained cozy warm-stone styles so it looks calm even if CSS chunks failed.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [autoRecovering, setAutoRecovering] = useState(false);
  const isSkew = isChunkSkewError(error);

  useEffect(() => {
    if (attemptChunkAutoRecovery(error)) {
      setAutoRecovering(true);
    }
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: "24px",
          background: "#181614",
          color: "#e7e0d5",
          fontFamily:
            '"SF Pro Rounded", "Avenir Next", -apple-system, BlinkMacSystemFont, system-ui, sans-serif',
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "430px",
            background: "#221f1c",
            border: "1px solid rgba(235, 228, 218, 0.14)",
            borderRadius: "24px",
            padding: "32px 28px",
            textAlign: "center",
          }}
        >
          <h1
            style={{
              margin: "0 0 10px",
              fontFamily: '"New York", "Iowan Old Style", Georgia, serif',
              fontWeight: 500,
              fontSize: "24px",
              color: "#f0eae0",
            }}
          >
            {autoRecovering
              ? "Syncing to the latest build..."
              : isSkew
                ? "A fresh build is ready"
                : "LoveMyself paused unexpectedly"}
          </h1>
          <p
            style={{
              margin: "0 0 22px",
              fontSize: "13px",
              lineHeight: 1.6,
              color: "#b2a799",
            }}
          >
            {autoRecovering
              ? "Refreshing cleanly right now. Your entries and unsaved drafts stay safe on your device."
              : "Your entries and unsaved drafts are safely stored on your device. Refresh cleanly to continue."}
          </p>

          {!autoRecovering && (
            <div style={{ display: "flex", gap: "10px", justifyContent: "center", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => void clearShellCachesAndReload()}
                style={{
                  background: "#e5ddd2",
                  color: "#181614",
                  border: 0,
                  borderRadius: "999px",
                  padding: "10px 20px",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Refresh cleanly
              </button>
              <button
                type="button"
                onClick={() => reset()}
                style={{
                  background: "transparent",
                  color: "#d4cabd",
                  border: "1px solid rgba(235, 228, 218, 0.2)",
                  borderRadius: "999px",
                  padding: "10px 18px",
                  fontSize: "13px",
                  cursor: "pointer",
                }}
              >
                Try again
              </button>
            </div>
          )}

          {!autoRecovering && (
            <div
              style={{
                marginTop: "20px",
                paddingTop: "14px",
                borderTop: "1px solid rgba(235, 228, 218, 0.08)",
                fontSize: "11px",
                color: "#877d72",
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                wordBreak: "break-word",
              }}
            >
              {extractErrorMessage(error) || "Client-side exception"}
            </div>
          )}
        </div>
      </body>
    </html>
  );
}
