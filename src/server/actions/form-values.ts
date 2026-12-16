/** String fields of a FormData, echoed back to forms so input survives a failed submit. */
export function formValues(fd: FormData): Record<string, string> {
  return Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
}
