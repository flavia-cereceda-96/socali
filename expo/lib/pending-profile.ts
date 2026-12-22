import { setMyAvatar, updateMe } from "@/lib/api.gen";

type PendingProfile = { photoBase64: string | null; bio: string };

// Chosen on the sign-up form before there is an account to save it to. Kept only while the app stays open.
let pending: PendingProfile | null = null;

export function setPendingProfile(next: PendingProfile | null) {
  pending = next;
}

/**
 * Saves the photo and bio from the sign-up form once the new account is signed in. Returns false when one of them
 * wasn't saved; the account exists either way, so this never holds the person back.
 */
export async function savePendingProfile(): Promise<boolean> {
  const mine = pending;
  pending = null;
  if (!mine) return true;
  const about = mine.bio.trim();
  const saved = await Promise.allSettled([
    mine.photoBase64 ? setMyAvatar({ imageBase64: mine.photoBase64 }) : Promise.resolve(),
    about ? updateMe({ bio: about }) : Promise.resolve(),
  ]);
  return saved.every((result) => result.status === "fulfilled");
}
