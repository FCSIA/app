/** What someone typed while their message was sending, without the part that was sent. */
export function textAfterSent(current: string, sent: string) {
  if (!current.startsWith(sent)) return current;
  return current.slice(sent.length).trimStart();
}
