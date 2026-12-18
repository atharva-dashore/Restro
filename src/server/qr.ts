import "server-only";
import QRCode from "qrcode";
import { env } from "@/lib/env";
import { QR_OPTIONS, tableUrl as siteTableUrl } from "@/lib/table-url";

export const tableUrl = (slug: string, token: string) => siteTableUrl(env.APP_URL, slug, token);

/** QR code as inline SVG, crisp at any print size. */
export async function qrSvg(text: string): Promise<string> {
  return QRCode.toString(text, QR_OPTIONS);
}
