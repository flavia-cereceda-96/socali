DROP POLICY IF EXISTS "Signed-in users can view comment votes" ON public.comment_votes;
DROP POLICY IF EXISTS "Signed-in users can view feedback votes" ON public.feedback_votes;
CREATE POLICY "Users can view their own comment votes" ON public.comment_votes FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can view their own feedback votes" ON public.feedback_votes FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.get_feedback_votes()
RETURNS TABLE(feedback_id uuid, user_id uuid, vote_type text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT v.feedback_id, CASE WHEN v.user_id = auth.uid() THEN v.user_id END, v.vote_type
  FROM public.feedback_votes v WHERE auth.uid() IS NOT NULL
$$;
CREATE OR REPLACE FUNCTION public.get_comment_votes()
RETURNS TABLE(comment_id uuid, user_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT v.comment_id, CASE WHEN v.user_id = auth.uid() THEN v.user_id END
  FROM public.comment_votes v WHERE auth.uid() IS NOT NULL
$$;
REVOKE ALL ON FUNCTION public.get_feedback_votes() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_comment_votes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_feedback_votes() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_comment_votes() TO authenticated;