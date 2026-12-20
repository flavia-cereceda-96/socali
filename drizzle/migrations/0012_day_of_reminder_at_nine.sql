CREATE OR REPLACE FUNCTION public.due_reminders(_now timestamptz DEFAULT now())
RETURNS TABLE(user_id uuid, event_id uuid, type text, dedupe_key text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH clock AS (
    SELECT p.user_id, (_now AT TIME ZONE p.notification_timezone) AS local_now
    FROM public.profiles p
  ),
  -- Plans with a set date that a person made and has not declined, or said yes to.
  going AS (
    SELECT e.created_by AS user_id, e.id, e.date, e.end_date, e.time
    FROM public.events e
    WHERE e.date_confirmed AND e.date IS NOT NULL AND e.creator_rsvp IS DISTINCT FROM 'declined'
    UNION
    SELECT ep.user_id, e.id, e.date, e.end_date, e.time
    FROM public.events e
    JOIN public.event_participants ep ON ep.event_id = e.id
    WHERE e.date_confirmed AND e.date IS NOT NULL AND ep.status = 'confirmed'
  )
  -- The morning of a plan: 9:00, or an hour before a plan that starts earlier than 10:00.
  SELECT c.user_id, g.id, 'event_reminder'::text, 'event_reminder:' || g.id || ':' || c.user_id || ':' || g.date
  FROM clock c
  JOIN going g ON g.user_id = c.user_id
  WHERE g.date = c.local_now::date
    AND c.local_now::time >= CASE
      WHEN g.time IS NULL OR g.time >= time '10:00' THEN time '09:00'
      WHEN g.time < time '01:00' THEN time '00:00'
      ELSE g.time - interval '1 hour'
    END
    AND (g.time IS NULL OR g.time >= c.local_now::time)
  UNION ALL
  -- Sunday evening from 20:00: one reminder when the coming Monday to Sunday holds at least one plan.
  SELECT c.user_id, NULL::uuid, 'week_ahead'::text, 'week_ahead:' || c.user_id || ':' || c.local_now::date
  FROM clock c
  WHERE extract(dow FROM c.local_now) = 0
    AND c.local_now::time >= time '20:00'
    AND EXISTS (
      SELECT 1 FROM going g
      WHERE g.user_id = c.user_id
        AND g.date <= c.local_now::date + 7
        AND COALESCE(g.end_date, g.date) >= c.local_now::date + 1
    )
  UNION ALL
  -- The day a date poll closes, from 8:00.
  SELECT c.user_id, e.id, 'poll_closing'::text, 'poll_closing:' || e.id || ':' || c.user_id || ':' || e.poll_deadline
  FROM clock c
  JOIN public.event_participants ep ON ep.user_id = c.user_id
  JOIN public.events e ON e.id = ep.event_id
  WHERE ep.status IN ('confirmed', 'pending', 'suggested', 'maybe')
    AND NOT e.date_confirmed
    AND e.poll_deadline = c.local_now::date
    AND extract(hour FROM c.local_now) >= 8
$$;

REVOKE ALL ON FUNCTION public.due_reminders(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.due_reminders(timestamptz) TO service_role;