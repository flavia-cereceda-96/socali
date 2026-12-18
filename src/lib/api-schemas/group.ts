import { z } from "zod/v4";

// A group as the phone app shows it.
export const Group = z.object({
  id: z.uuid(),
  name: z.string(),
  emoji: z.string(),
  description: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  memberCount: z.number().int(),
});

export type GroupRow = {
  id: string;
  name: string;
  emoji: string;
  description: string | null;
  avatar_url: string | null;
};

export function toGroup(row: GroupRow, memberCount: number): z.input<typeof Group> {
  return {
    id: row.id,
    name: row.name,
    emoji: row.emoji,
    description: row.description,
    avatarUrl: row.avatar_url,
    memberCount,
  };
}
