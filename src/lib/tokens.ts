import { createHash, randomBytes } from "node:crypto";

/** 128-bit URL-safe random token (22 chars). Used for QR table tokens. */
export function newToken(bytes = 16): string {
  return randomBytes(bytes).toString("base64url");
}

/** SHA-256 (hex) of a token. Store this, never the token itself. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
