/**
 * Reads what people type or paste in whatever form it arrives, so a form can
 * tidy it instead of sending them back to fix it.
 */

/** A join code from typed text ("ab12 cd34") or from a whole pasted join link. */
export function readJoinCode(input: string) {
  const fromLink = /[?&](?:joinCode|unitCode)=([^&#\s]+)/i.exec(input)?.[1];
  return (fromLink ?? input).replace(/[^a-z0-9]/gi, "").toUpperCase();
}

/** A school ID without the spaces a keyboard suggestion or a paste adds. */
export function readSchoolId(input: string) {
  return input.replace(/\s+/g, "").toUpperCase();
}

/** A secure web address from "school.org/page" or "http://…", or null when it isn't one. */
export function readLink(input: string) {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(text)?.[1]?.toLowerCase();
  if (scheme && scheme !== "http" && scheme !== "https") return null;
  const address = scheme ? text.slice(scheme.length + 3) : text;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?([/?#]\S*)?$/i.test(address) ? `https://${address}` : null;
}

/** Whole minutes from an hours box ("1", "1.5", "1:30") and a minutes box, or null. */
export function readDuration(hours: string, minutes: string) {
  const extra = minutes.trim() || "0";
  const text = hours.trim().replace(",", ".") || "0";
  if (!/^\d+$/.test(extra)) return null;
  const clock = /^(\d+):([0-5]\d)$/.exec(text);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]) + Number(extra);
  if (!/^(\d+\.?\d*|\.\d+)$/.test(text)) return null;
  return Math.round(Number(text) * 60) + Number(extra);
}
