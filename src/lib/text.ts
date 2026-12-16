/** Typographic apostrophes and quotes for display names ("Daxi's" → "Daxi’s"). */
export function typographic(s: string): string {
  return s
    .replace(/(\w)'(\w)/g, "$1’$2")
    .replace(/'(?=\s|$)/g, "’")
    .replace(/(^|\s)'/g, "$1‘")
    .replace(/(^|\s)"/g, "$1“")
    .replace(/"/g, "”");
}
