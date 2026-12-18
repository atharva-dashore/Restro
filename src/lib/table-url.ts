/** The link printed in a table's QR code. Pure, so the browser can draw the codes too. */
export const tableUrl = (site: string, slug: string, token: string) => new URL(`/r/${slug}/t/${token}`, site).toString();

/** "M" error correction survives a scuffed or slightly wet sticker. */
export const QR_OPTIONS = { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#1a1916", light: "#ffffff" } } as const;
