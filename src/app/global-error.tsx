"use client";

/** Last resort: the root layout itself failed, so no shared styles or fonts here. */
export default function GlobalError() {
  return (
    <html lang="en">
      <body style={{ margin: 0, padding: "20vh 20px", background: "#f6f5f1", color: "#1a1916", fontFamily: "system-ui, sans-serif", textAlign: "center" }}>
        <h1>Something went wrong</h1>
        <p>Please reload the page.</p>
        <button type="button" onClick={() => location.reload()} style={{ padding: "12px 24px", font: "inherit" }}>
          Reload
        </button>
      </body>
    </html>
  );
}
