import "server-only";
import QRCode from "qrcode";
import { env } from "@/lib/env";

/** The link printed in a table's QR code. */
export function tableUrl(slug: string, token: string): string {
  return new URL(`/r/${slug}/t/${token}`, env.APP_URL).toString();
}

/**
 * QR code as inline SVG (crisp at any print size, no client JS). Error
 * correction "M" survives a scuffed or slightly wet sticker.
 */
export async function qrSvg(text: string): Promise<string> {
  return QRCode.toString(text, { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#1a1916", light: "#ffffff" } });
}
