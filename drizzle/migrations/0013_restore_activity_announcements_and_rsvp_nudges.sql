CREATE POLICY "Members can announce their own activity" ON public.activity_feed
  FOR INSERT TO authenticated WITH CHECK (source_user_id = auth.uid());

DROP POLICY verified_activity_actor ON public.activity_feed;
CREATE POLICY verified_activity_actor ON public.activity_feed AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (
  source_user_id = auth.uid() AND dedupe_key IS NULL AND type <> 'rsvp_nudge' AND (
    (event_id IS NOT NULL
      AND (public.is_event_creator(event_id, auth.uid()) OR public.is_event_participant(event_id, auth.uid()))
      AND (public.is_event_creator(event_id, user_id) OR public.is_event_participant(event_id, user_id)))
    OR (group_id IS NOT NULL AND public.is_group_admin(group_id, auth.uid()) AND public.is_group_member(group_id, user_id))
  ));

CREATE INDEX IF NOT EXISTS activity_feed_rsvp_nudge_idx ON public.activity_feed (event_id, user_id, created_at) WHERE type = 'rsvp_nudge';

-- Organisers ask guests who have not answered to reply: one nudge per guest and plan an hour.
CREATE OR REPLACE FUNCTION public.nudge_plan_guests(_event_id uuid, _user_ids uuid[] DEFAULT NULL)
RETURNS TABLE(nudged_user_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_event_admin(_event_id, auth.uid()) THEN
    RAISE EXCEPTION 'Only organisers can nudge guests' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  INSERT INTO public.activity_feed AS a (user_id, type, event_id, source_user_id)
  SELECT p.user_id, 'rsvp_nudge', _event_id, auth.uid()
  FROM public.event_participants p
  WHERE p.event_id = _event_id
    AND p.status NOT IN ('confirmed', 'declined')
    AND p.user_id <> auth.uid()
    AND (_user_ids IS NULL OR p.user_id = ANY(_user_ids))
    AND NOT EXISTS (
      SELECT 1 FROM public.activity_feed n
      WHERE n.type = 'rsvp_nudge' AND n.event_id = _event_id AND n.user_id = p.user_id
        AND n.created_at > now() - interval '1 hour'
    )
  RETURNING a.user_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.nudge_plan_guests(uuid, uuid[]) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.nudge_plan_guests(uuid, uuid[]) TO authenticated;

-- Who was nudged in the last hour, for the plan's organisers only.
CREATE OR REPLACE FUNCTION public.recently_nudged_guests(_event_id uuid)
RETURNS TABLE(nudged_user_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT DISTINCT n.user_id FROM public.activity_feed n
  WHERE auth.uid() IS NOT NULL AND public.is_event_admin(_event_id, auth.uid())
    AND n.type = 'rsvp_nudge' AND n.event_id = _event_id AND n.created_at > now() - interval '1 hour'
$$;
REVOKE EXECUTE ON FUNCTION public.recently_nudged_guests(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.recently_nudged_guests(uuid) TO authenticated;