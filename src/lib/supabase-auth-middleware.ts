import { createMiddleware } from "@tanstack/react-start";

/**
 * Sends the signed-in user's access token with every server-function call, the way
 * supabase.functions.invoke did. The Supabase client is loaded inside the handler so
 * nothing is constructed when this module is imported on the server.
 */
export const attachSupabaseAuth = createMiddleware({ type: "function" }).client(async ({ next }) => {
  const { supabase } = await import("@/integrations/supabase/client");
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return next(token ? { headers: { Authorization: `Bearer ${token}` } } : {});
});
