/** "15 Dec, 8:42 pm" in the restaurant's own timezone. */
export const shortDateTime = (at: number | Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone }).format(at);
