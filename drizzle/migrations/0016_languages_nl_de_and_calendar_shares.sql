ALTER TABLE public.profiles DROP CONSTRAINT profiles_preferred_language_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_preferred_language_check
  CHECK (preferred_language = ANY (ARRAY['en'::text, 'es'::text, 'fr'::text, 'nl'::text, 'de'::text]));

CREATE TABLE public.calendar_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (requester_id <> recipient_id)
);
-- One share per pair of people, whoever asked.
CREATE UNIQUE INDEX calendar_shares_pair_idx
  ON public.calendar_shares (LEAST(requester_id, recipient_id), GREATEST(requester_id, recipient_id));
CREATE INDEX calendar_shares_requester_idx ON public.calendar_shares (requester_id);
CREATE INDEX calendar_shares_recipient_idx ON public.calendar_shares (recipient_id);

-- Only the answer can change, so an accepted share can never be pointed at someone else.
GRANT SELECT, INSERT, DELETE ON public.calendar_shares TO authenticated;
GRANT UPDATE (status) ON public.calendar_shares TO authenticated;
GRANT ALL ON public.calendar_shares TO service_role;
ALTER TABLE public.calendar_shares ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.can_share_calendar_with(_other uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.friends f
      WHERE f.status = 'accepted'
        AND ((f.user_id = auth.uid() AND f.friend_id = _other) OR (f.user_id = _other AND f.friend_id = auth.uid()))
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.user_blocks b
      WHERE (b.blocker_id = auth.uid() AND b.blocked_user_id = _other)
         OR (b.blocker_id = _other AND b.blocked_user_id = auth.uid())
    )
$$;
REVOKE EXECUTE ON FUNCTION public.can_share_calendar_with(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_share_calendar_with(uuid) TO authenticated, service_role;

CREATE POLICY "People see their own calendar shares" ON public.calendar_shares
  FOR SELECT TO authenticated
  USING (requester_id = (select auth.uid()) OR recipient_id = (select auth.uid()));
CREATE POLICY "Friends can ask to share calendars" ON public.calendar_shares
  FOR INSERT TO authenticated
  WITH CHECK (requester_id = (select auth.uid()) AND status = 'pending' AND public.can_share_calendar_with(recipient_id));
CREATE POLICY "The person asked can accept" ON public.calendar_shares
  FOR UPDATE TO authenticated
  USING (recipient_id = (select auth.uid()))
  WITH CHECK (recipient_id = (select auth.uid()) AND status = 'accepted');
CREATE POLICY "Either person can end a calendar share" ON public.calendar_shares
  FOR DELETE TO authenticated
  USING (requester_id = (select auth.uid()) OR recipient_id = (select auth.uid()));

-- A friend's plans by name, only while the friendship and an accepted share both exist.
CREATE FUNCTION public.shared_calendar_plans(_friend_id uuid, _from date, _to date)
RETURNS TABLE(event_id uuid, title text, emoji text, first_day date, last_day date, start_time time, end_time time)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT e.id, e.title, e.emoji, e.date, COALESCE(e.end_date, e.date), e."time", e.end_time
  FROM public.events e
  WHERE auth.uid() IS NOT NULL
    AND _to >= _from
    AND _to - _from <= 100
    AND public.can_share_calendar_with(_friend_id)
    AND EXISTS (
      SELECT 1 FROM public.calendar_shares s
      WHERE s.status = 'accepted'
        AND ((s.requester_id = auth.uid() AND s.recipient_id = _friend_id)
          OR (s.requester_id = _friend_id AND s.recipient_id = auth.uid()))
    )
    AND e.date IS NOT NULL
    AND e.date <= _to
    AND COALESCE(e.end_date, e.date) >= _from
    AND (
      (e.created_by = _friend_id AND e.creator_rsvp <> 'declined')
      OR EXISTS (
        SELECT 1 FROM public.event_participants p
        WHERE p.event_id = e.id AND p.user_id = _friend_id AND p.status = 'confirmed'
      )
    )
  ORDER BY e.date, e."time" NULLS FIRST, e.id
$$;
REVOKE EXECUTE ON FUNCTION public.shared_calendar_plans(uuid, date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.shared_calendar_plans(uuid, date, date) TO authenticated, service_role;