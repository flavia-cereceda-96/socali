import { setMyAvatar, updateMe } from "@/lib/api.gen";

type PendingProfile = { photoBase64: string | null; bio: string };

// Chosen on the sign-up form before there is an account to save it to. Kept only while the app stays open.
let pending: PendingProfile | null = null;

// The email and password from the sign-up form, kept only in memory until the new account is signed in, for when
// the email link comes back already used.
let login: { email: string; password: string } | null = null;

export function setPendingLogin(next: { email: string; password: string } | null) {
  login = next;
}

export function hasPendingLogin(): boolean {
  return login !== null;
}

/** Hands the kept email and password over once and forgets them. */
export function takePendingLogin(): { email: string; password: string } | null {
  const mine = login;
  login = null;
  return mine;
}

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
  // Signed in now, so the password from the form is no longer needed.
  login = null;
  if (!mine) return true;
  const about = mine.bio.trim();
  const saved = await Promise.allSettled([
    mine.photoBase64 ? setMyAvatar({ imageBase64: mine.photoBase64 }) : Promise.resolve(),
    about ? updateMe({ bio: about }) : Promise.resolve(),
  ]);
  return saved.every((result) => result.status === "fulfilled");
}
