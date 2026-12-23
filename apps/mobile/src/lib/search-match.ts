const words = (value: string) => ` ${value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()}`;

/** Whether every word typed starts a word in the text, so "rob" finds "Robotics" but not "problem". */
export function matchesWords(search: string, ...values: (string | null | undefined)[]) {
  const text = words(values.filter(Boolean).join(" "));
  return words(search).trim().split(" ").every((term) => text.includes(` ${term}`));
}
