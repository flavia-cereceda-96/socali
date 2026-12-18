import { z } from "zod/v4";

// A person as the phone app shows them. `name` is the display name, else @username.
export const Person = z.object({
  userId: z.uuid(),
  name: z.string(),
  username: z.string(),
  avatarUrl: z.string().nullable(),
});

export type PersonRow = {
  user_id: string;
  username: string | null;
  display_name?: string | null;
  avatar_url: string | null;
};

export function toPerson(row: PersonRow): z.input<typeof Person> {
  const username = row.username ?? "";
  const display = row.display_name?.trim();
  return {
    userId: row.user_id,
    name: display || (username ? `@${username}` : "Someone"),
    username,
    avatarUrl: row.avatar_url,
  };
}
