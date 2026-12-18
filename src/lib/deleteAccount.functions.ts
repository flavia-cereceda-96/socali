import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createAdminClient, getRequestUser } from "@/lib/server-supabase";

const bodySchema = z.object({ confirmation: z.literal("DELETE") }).strict();
const FAILED = "Deletion could not be completed. Please retry or contact support.";

/**
 * Permanently deletes the signed-in user's account: storage files first, then all public
 * data through the service-role-only purge RPC, then the auth account.
 */
export const deleteAccount = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => bodySchema.parse(input))
  .handler(async (): Promise<{ deleted: true }> => {
    const user = await getRequestUser();
    if (!user) throw new Error("Sign in required");
    const admin = createAdminClient();
    if (!admin) throw new Error("Account deletion is unavailable");

    const check = <T,>(result: { data: T; error: unknown }) => {
      if (result.error) throw new Error(FAILED);
      return result.data;
    };
    try {
      const events = check(await admin.from("events").select("id").eq("created_by", user.id)) || [];
      const groups = check(await admin.from("groups").select("id").eq("created_by", user.id)) || [];
      const ownPhotos = check(await admin.from("event_photos").select("storage_path").eq("user_id", user.id)) || [];
      const eventPhotos = events.length
        ? check(
            await admin
              .from("event_photos")
              .select("storage_path")
              .in(
                "event_id",
                events.map((e) => e.id as string),
              ),
          ) || []
        : [];
      const removeFolder = async (bucket: string, prefix: string): Promise<void> => {
        // Remove each page before listing again, so offsets cannot skip deleted objects.
        for (;;) {
          const files = check(await admin.storage.from(bucket).list(prefix, { limit: 100 })) || [];
          if (!files.length) return;
          const objects: string[] = [];
          for (const file of files) {
            const path = `${prefix}/${file.name}`;
            if (file.id) objects.push(path);
            else await removeFolder(bucket, path);
          }
          if (objects.length) check(await admin.storage.from(bucket).remove(objects));
        }
      };
      await removeFolder("avatars", user.id);
      await removeFolder("event-photos", user.id);
      const paths = [...new Set([...ownPhotos, ...eventPhotos].map((p) => p.storage_path as string))];
      for (let i = 0; i < paths.length; i += 100) {
        check(await admin.storage.from("event-photos").remove(paths.slice(i, i + 100)));
      }
      for (const group of groups) await removeFolder("group-avatars", group.id as string);
      check(await admin.rpc("purge_account_data", { _user_id: user.id }));
      const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
      if (deleteError) throw new Error(FAILED);
      return { deleted: true };
    } catch {
      throw new Error(FAILED);
    }
  });
