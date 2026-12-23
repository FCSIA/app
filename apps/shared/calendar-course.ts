/**
 * Canvas writes the course after each assignment, as in "Final Presentation [P2-AP Microeconomics-WALLACE]".
 * This splits it off and names the class the way the student's own schedule does.
 */
export function splitCourseFromTitle(title: string, classNames: readonly string[] = []): { title: string; course: string | null } {
  const match = /^(.*\S)\s*\[([^[\]]+)\]\s*$/.exec(title);
  if (!match) return { title, course: null };
  const label = match[2]!.trim();
  return { title: match[1]!, course: matchClass(label, classNames) ?? tidyCourse(label) };
}

/** The class that shares the most words with a Canvas course name, or null when none is close. */
export function matchClass(label: string, classNames: readonly string[]): string | null {
  const wanted = words(label);
  let best: { name: string; score: number } | null = null;
  let tied = false;
  for (const name of new Set(classNames)) {
    const own = words(name);
    if (!own.size || !wanted.size) continue;
    let shared = 0;
    for (const word of own) if (wanted.has(word)) shared += 1;
    // Most of the class's own name has to be there. Extra words, such as the teacher, don't count against it.
    if (shared / own.size < 0.6 || shared < Math.min(2, own.size)) continue;
    // Level and part are what tell "Biology" from "AP Biology" or "Biology Honors".
    let score = shared / own.size + shared * 0.1;
    for (const mark of LEVELS) if (own.has(mark) !== wanted.has(mark)) score -= 0.5;
    if (best && Math.abs(score - best.score) < 0.001) tied = true;
    else if (!best || score > best.score) {
      best = { name, score };
      tied = false;
    }
  }
  return best && !tied && best.score > 0.5 ? best.name : null;
}

const LEVELS = ["ap", "honors", "gifted", "1", "2", "3", "4"];
const SAME: Record<string, string> = { h: "honors", hon: "honors", honours: "honors", i: "1", ii: "2", iii: "3", iv: "4", intro: "introduction", micro: "microeconomics", macro: "macroeconomics", lit: "literature", comp: "composition", calc: "calculus", chem: "chemistry", bio: "biology", psych: "psychology" };
const FILLER = new Set(["and", "of", "the", "to", "a", "in", "for", "with", "fall", "spring", "period"]);

function words(value: string) {
  return new Set(
    value
      .replace(/^\s*P\d+\s*[-–:]\s*/i, "")
      .toLowerCase()
      .replace(/&/g, " ")
      .split(/[^a-z0-9]+/)
      .filter((word) => word && !FILLER.has(word))
      .map((word) => SAME[word] ?? word),
  );
}

/** "P2-AP Microeconomics-WALLACE" as "AP Microeconomics", for a class that isn't on the schedule. */
function tidyCourse(label: string) {
  return label
    .replace(/^\s*P\d+\s*[-–:]\s*/i, "")
    .replace(/\s*[-–]\s*[A-Z][A-Z'’]{2,}\s*$/, "")
    .trim() || label;
}
