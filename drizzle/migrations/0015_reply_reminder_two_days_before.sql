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
  UNION ALL
  -- Two days before a plan: guests who still have not answered, once per plan and date. A plan without a time
  -- counts from 9:00. The three-hour window lets a missed hourly run catch up while "in 2 days" stays true.
  SELECT c.user_id, e.id, 'reply_reminder'::text, 'reply_reminder:' || e.id || ':' || c.user_id || ':' || e.date
  FROM clock c
  JOIN public.event_participants ep ON ep.user_id = c.user_id
  JOIN public.events e ON e.id = ep.event_id
  WHERE ep.status NOT IN ('confirmed', 'declined')
    AND e.date_confirmed AND e.date IS NOT NULL
    AND e.created_by <> c.user_id
    -- Someone invited moments ago has just had the invitation itself.
    AND ep.created_at <= _now - interval '3 hours'
    AND c.local_now >= (e.date + COALESCE(e.time, time '09:00')) - interval '48 hours'
    AND c.local_now <  (e.date + COALESCE(e.time, time '09:00')) - interval '45 hours'
$$;

REVOKE ALL ON FUNCTION public.due_reminders(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.due_reminders(timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.generate_due_notifications()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE total integer := 0;
BEGIN
  -- A reply reminder comes from the plan's organizer, so it names them and respects blocks.
  INSERT INTO public.activity_feed(user_id, event_id, type, dedupe_key, source_user_id)
  SELECT d.user_id, d.event_id, d.type, d.dedupe_key,
    CASE WHEN d.type = 'reply_reminder' THEN (SELECT e.created_by FROM public.events e WHERE e.id = d.event_id) END
  FROM public.due_reminders(now()) d
  ON CONFLICT(dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
  GET DIAGNOSTICS total = ROW_COUNT;
  UPDATE public.push_outbox SET status = 'pending'
  WHERE status IN ('failed', 'processing') AND retry_at <= now() AND attempts < 6 AND created_at > now() - interval '1 day';
  RETURN total;
END; $function$;

-- A reply given through an invite link creates the guest's row, which the reply trigger (updates only) never sees.
CREATE OR REPLACE FUNCTION public.join_event_via_invite(_token uuid, _status text DEFAULT 'confirmed'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _event_id uuid;
  _user_id uuid := auth.uid();
  _creator_id uuid;
  _was_guest boolean;
BEGIN
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;
  IF _status NOT IN ('confirmed', 'declined', 'pending') THEN
    RAISE EXCEPTION 'Invalid status';
  END IF;

  SELECT event_id INTO _event_id
  FROM public.event_invite_links
  WHERE token = _token
  LIMIT 1;

  IF _event_id IS NULL THEN
    RAISE EXCEPTION 'Invalid invite link';
  END IF;

  SELECT created_by INTO _creator_id FROM public.events WHERE id = _event_id;
  IF _creator_id = _user_id THEN
    RETURN _event_id;
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.event_participants WHERE event_id = _event_id AND user_id = _user_id) INTO _was_guest;

  INSERT INTO public.event_participants (event_id, user_id, status)
  VALUES (_event_id, _user_id, _status)
  ON CONFLICT (event_id, user_id) DO UPDATE SET status = EXCLUDED.status;

  IF NOT _was_guest AND _creator_id IS NOT NULL AND _status IN ('confirmed', 'declined') THEN
    INSERT INTO public.activity_feed (user_id, type, event_id, source_user_id, is_read)
    VALUES (_creator_id, 'rsvp_' || _status, _event_id, _user_id, false);
  END IF;

  RETURN _event_id;
END;
$function$;

-- Turning push on with every kind of alert off would deliver nothing: start from the usual kinds instead.
CREATE OR REPLACE FUNCTION public.default_push_categories()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.push_notifications AND NOT OLD.push_notifications
     AND NOT (NEW.push_plans OR NEW.push_rsvps OR NEW.push_comments OR NEW.push_group_chat OR NEW.push_friends) THEN
    NEW.push_plans := true;
    NEW.push_rsvps := true;
    NEW.push_comments := true;
    NEW.push_friends := true;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER profiles_default_push_categories
  BEFORE UPDATE OF push_notifications ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.default_push_categories();