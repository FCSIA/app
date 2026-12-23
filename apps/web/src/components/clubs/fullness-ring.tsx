const RADIUS = 6.5;
const LENGTH = 2 * Math.PI * RADIUS;

/** Fills up as a club nears its member limit. The count beside it says the same in words. */
export function FullnessRing({ members, limit }: { members: number; limit: number }) {
  const filled = limit > 0 ? Math.min(1, members / limit) : 1;
  return (
    <svg viewBox="0 0 16 16" className="size-4 -rotate-90" fill="none" strokeWidth={2.5} aria-hidden>
      <circle cx={8} cy={8} r={RADIUS} className="stroke-border" />
      <circle
        cx={8}
        cy={8}
        r={RADIUS}
        stroke="currentColor"
        strokeLinecap="round"
        strokeDasharray={`${LENGTH * filled} ${LENGTH}`}
      />
    </svg>
  );
}
