import { displayName, type PersonName } from './user-name';

type AvatarIdentity = PersonName & { _id?: string | null; userId?: string | null; uniqueId?: string | null };

/** 32-bit FNV-1a followed by a murmur3 finalizer, so ids that differ only in
 *  their last characters still land on distant hues. */
function hashString(value: string) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

/** The stable seed for a person: their id when the data has one, else name. */
export function avatarSeed(person: AvatarIdentity | null | undefined, fallbackName = '') {
  return person?._id || person?.userId || person?.uniqueId || displayName(person) || fallbackName;
}

/** Two hues for a deterministic two-stop gradient (like avatar.vercel.sh, but
 *  local). Lightness and chroma are fixed per theme in the classes below, so
 *  contrast for the initials never depends on the seed. */
export function avatarGradientHues(seed: string) {
  const hash = hashString(seed);
  const from = hash % 360;
  // Second stop is a neighbouring hue (35–94° away) so the blend stays clean
  // and never passes through grey.
  const to = (from + 35 + ((hash >>> 9) % 60)) % 360;
  return { from, to };
}
