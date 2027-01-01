-- Every day a repeating thing falls on from _from to _to: the first day, then each step after it, up to _until.
-- 'monthly' keeps the day of the month and skips months that don't have it.
CREATE OR REPLACE FUNCTION public.repeat_days(_start date, _repeat text, _until date, _from date, _to date)
 RETURNS SETOF date
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  WITH p AS (
    SELECT
      CASE _repeat WHEN 'daily' THEN 1 WHEN 'weekly' THEN 7 WHEN 'biweekly' THEN 14 END AS step,
      LEAST(_to, COALESCE(_until, _to)) AS last
  )
  SELECT _start FROM p
  WHERE COALESCE(_repeat, 'none') NOT IN ('daily', 'weekly', 'biweekly', 'monthly') AND _start BETWEEN _from AND _to
  UNION ALL
  SELECT _start + n * p.step
  FROM p
  CROSS JOIN LATERAL generate_series(
    GREATEST(0, ceil((_from - _start)::numeric / p.step)::int),
    floor((p.last - _start)::numeric / p.step)::int
  ) AS n
  WHERE p.step IS NOT NULL
  UNION ALL
  SELECT x.d
  FROM p
  CROSS JOIN LATERAL generate_series(
    GREATEST(0, ((extract(year FROM _from) - extract(year FROM _start)) * 12 + extract(month FROM _from) - extract(month FROM _start))::int - 1),
    ((extract(year FROM p.last) - extract(year FROM _start)) * 12 + extract(month FROM p.last) - extract(month FROM _start))::int
  ) AS n
  CROSS JOIN LATERAL (SELECT (_start + make_interval(months => n))::date AS d) x
  WHERE _repeat = 'monthly'
    AND x.d BETWEEN _from AND p.last
    AND extract(day FROM x.d) = extract(day FROM _start)
$function$;

-- Unavailable time that repeats: one row holds the rule, with the days taken out of it.
ALTER TABLE public.unavailable_blocks
  ADD COLUMN repeat text NOT NULL DEFAULT 'none',
  ADD COLUMN repeat_until date,
  ADD COLUMN skipped_days date[] NOT NULL DEFAULT '{}',
  ADD CONSTRAINT unavailable_blocks_repeat_known CHECK (repeat IN ('none', 'daily', 'weekly', 'biweekly', 'monthly')),
  ADD CONSTRAINT unavailable_blocks_until_after_day CHECK (repeat_until IS NULL OR repeat_until >= day);

-- The caller's own unavailable time, one row per day it falls on, label included. Row-level security keeps it to the owner.
CREATE OR REPLACE FUNCTION public.my_unavailable(_from date, _to date)
 RETURNS TABLE(id uuid, day date, start_time time without time zone, end_time time without time zone, label text, repeat text, repeat_until date, first_day date)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT u.id, o.day, u.start_time, u.end_time, u.label, u.repeat, u.repeat_until, u.day
  FROM public.unavailable_blocks u
  CROSS JOIN LATERAL public.repeat_days(u.day, u.repeat, u.repeat_until, _from, _to) AS o(day)
  WHERE u.user_id = auth.uid()
    AND u.day <= _to
    AND _to >= _from AND _to - _from <= 100
    AND o.day <> ALL (u.skipped_days)
  ORDER BY o.day, u.start_time NULLS FIRST, u.id
$function$;
REVOKE EXECUTE ON FUNCTION public.my_unavailable(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_unavailable(date, date) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.friend_busy_days(_friend_ids uuid[], _from date, _to date)
 RETURNS TABLE(user_id uuid, day date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  WITH allowed AS (
    SELECT DISTINCT wanted.id
    FROM unnest(_friend_ids) AS wanted(id)
    WHERE auth.uid() IS NOT NULL
      AND _to >= _from
      AND _to - _from <= 100
      AND EXISTS (
        SELECT 1 FROM public.friends f
        WHERE f.status = 'accepted'
          AND ((f.user_id = auth.uid() AND f.friend_id = wanted.id) OR (f.user_id = wanted.id AND f.friend_id = auth.uid()))
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.user_blocks b
        WHERE (b.blocker_id = auth.uid() AND b.blocked_user_id = wanted.id)
           OR (b.blocker_id = wanted.id AND b.blocked_user_id = auth.uid())
      )
  ),
  busy AS (
    SELECT a.id, e.date AS first_day, COALESCE(e.end_date, e.date) AS last_day
    FROM allowed a
    JOIN public.events e ON e.created_by = a.id
    WHERE e.date IS NOT NULL
      AND e.creator_rsvp <> 'declined'
      AND e.date <= _to
      AND COALESCE(e.end_date, e.date) >= _from
    UNION ALL
    SELECT a.id, e.date, COALESCE(e.end_date, e.date)
    FROM allowed a
    JOIN public.event_participants p ON p.user_id = a.id AND p.status = 'confirmed'
    JOIN public.events e ON e.id = p.event_id
    WHERE e.date IS NOT NULL
      AND e.date <= _to
      AND COALESCE(e.end_date, e.date) >= _from
    UNION ALL
    -- Whole days marked unavailable, on every day the block repeats.
    SELECT a.id, o.day, o.day
    FROM allowed a
    JOIN public.unavailable_blocks u ON u.user_id = a.id
    CROSS JOIN LATERAL public.repeat_days(u.day, u.repeat, u.repeat_until, _from, _to) AS o(day)
    WHERE u.start_time IS NULL
      AND u.day <= _to
      AND o.day <> ALL (u.skipped_days)
  )
  SELECT DISTINCT b.id, d.day::date
  FROM busy b
  CROSS JOIN LATERAL generate_series(
    GREATEST(b.first_day, _from)::timestamp,
    LEAST(b.last_day, _to)::timestamp,
    interval '1 day'
  ) AS d(day)
  ORDER BY 1, 2
$function$;

CREATE OR REPLACE FUNCTION public.friend_busy_hours(_friend_ids uuid[], _from date, _to date)
 RETURNS TABLE(user_id uuid, day date, start_time time without time zone, end_time time without time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  WITH allowed AS (
    SELECT DISTINCT wanted.id
    FROM unnest(_friend_ids) AS wanted(id)
    WHERE auth.uid() IS NOT NULL
      AND _to >= _from
      AND _to - _from <= 100
      AND EXISTS (
        SELECT 1 FROM public.friends f
        WHERE f.status = 'accepted'
          AND ((f.user_id = auth.uid() AND f.friend_id = wanted.id) OR (f.user_id = wanted.id AND f.friend_id = auth.uid()))
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.user_blocks b
        WHERE (b.blocker_id = auth.uid() AND b.blocked_user_id = wanted.id)
           OR (b.blocker_id = wanted.id AND b.blocked_user_id = auth.uid())
      )
  ),
  plans AS (
    SELECT a.id, e.date AS first_day, COALESCE(e.end_date, e.date) AS last_day, e."time" AS starts, e.end_time AS ends
    FROM allowed a
    JOIN public.events e ON e.created_by = a.id
    WHERE e.date IS NOT NULL
      AND e.creator_rsvp <> 'declined'
      AND e.date <= _to
      AND COALESCE(e.end_date, e.date) >= _from
    UNION ALL
    SELECT a.id, e.date, COALESCE(e.end_date, e.date), e."time", e.end_time
    FROM allowed a
    JOIN public.event_participants p ON p.user_id = a.id AND p.status = 'confirmed'
    JOIN public.events e ON e.id = p.event_id
    WHERE e.date IS NOT NULL
      AND e.date <= _to
      AND COALESCE(e.end_date, e.date) >= _from
  ),
  busy AS (
    -- A plan on one day with a time is busy for its hours; one hour when it has no end.
    SELECT p.id, p.first_day AS day, p.starts AS start_time,
      CASE
        WHEN p.ends > p.starts THEN p.ends
        WHEN p.starts >= time '23:00' THEN time '24:00'
        ELSE p.starts + interval '1 hour'
      END AS end_time
    FROM plans p
    WHERE p.starts IS NOT NULL AND p.last_day = p.first_day
    UNION ALL
    -- A plan without a time, or over several days, takes each of its days whole.
    SELECT p.id, d.day::date, NULL::time, NULL::time
    FROM plans p
    CROSS JOIN LATERAL generate_series(
      GREATEST(p.first_day, _from)::timestamp,
      LEAST(p.last_day, _to)::timestamp,
      interval '1 day'
    ) AS d(day)
    WHERE p.starts IS NULL OR p.last_day > p.first_day
    UNION ALL
    -- Unavailable time, on every day the block repeats.
    SELECT a.id, o.day, u.start_time, u.end_time
    FROM allowed a
    JOIN public.unavailable_blocks u ON u.user_id = a.id
    CROSS JOIN LATERAL public.repeat_days(u.day, u.repeat, u.repeat_until, _from, _to) AS o(day)
    WHERE u.day <= _to
      AND o.day <> ALL (u.skipped_days)
  )
  SELECT DISTINCT b.id, b.day, b.start_time, b.end_time
  FROM busy b
  WHERE b.day BETWEEN _from AND _to
  ORDER BY 1, 2, 3 NULLS FIRST
$function$;

-- A plan that repeats: the rule and what each date starts from. Every date is a plan of its own, with its own answers.
CREATE TABLE public.plan_series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  repeat text NOT NULL,
  first_day date NOT NULL,
  until date,
  span_days integer NOT NULL DEFAULT 0,
  title text NOT NULL,
  emoji text NOT NULL DEFAULT '🎉',
  start_time time without time zone,
  end_time time without time zone,
  location text,
  latitude double precision,
  longitude double precision,
  link_url text,
  link_label text,
  invitee_ids uuid[] NOT NULL DEFAULT '{}',
  -- A vote before each date: what is asked, and how many days before the date it opens and closes.
  vote_day boolean NOT NULL DEFAULT false,
  vote_time boolean NOT NULL DEFAULT false,
  vote_what boolean NOT NULL DEFAULT false,
  vote_opens_days integer NOT NULL DEFAULT 7,
  vote_closes_days integer NOT NULL DEFAULT 2,
  -- The last day dates were made for, so a cancelled date never comes back.
  made_through date,
  stopped_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT plan_series_repeat_known CHECK (repeat IN ('daily', 'weekly', 'biweekly', 'monthly')),
  CONSTRAINT plan_series_until_after_first CHECK (until IS NULL OR until >= first_day),
  CONSTRAINT plan_series_span CHECK (span_days BETWEEN 0 AND 30),
  CONSTRAINT plan_series_title_length CHECK (char_length(title) BETWEEN 1 AND 120),
  CONSTRAINT plan_series_invitees CHECK (cardinality(invitee_ids) <= 50),
  CONSTRAINT plan_series_vote_days CHECK (vote_opens_days BETWEEN 1 AND 30 AND vote_closes_days BETWEEN 0 AND 29 AND vote_closes_days < vote_opens_days)
);
CREATE INDEX plan_series_created_by_idx ON public.plan_series (created_by);

GRANT SELECT, INSERT ON public.plan_series TO authenticated;
GRANT ALL ON public.plan_series TO service_role;
ALTER TABLE public.plan_series ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Organisers read their repeating plans" ON public.plan_series
  FOR SELECT TO authenticated USING (created_by = (select auth.uid()));
CREATE POLICY "Organisers start their repeating plans" ON public.plan_series
  FOR INSERT TO authenticated WITH CHECK (created_by = (select auth.uid()) AND made_through IS NULL AND stopped_at IS NULL);

ALTER TABLE public.events
  ADD COLUMN series_id uuid REFERENCES public.plan_series(id) ON DELETE SET NULL,
  ADD COLUMN repeat text,
  -- True when the vote asks what to do even before anyone has added an idea.
  ADD COLUMN poll_asks_what boolean NOT NULL DEFAULT false;
CREATE INDEX events_series_id_idx ON public.events (series_id, date) WHERE series_id IS NOT NULL;

-- A vote that asks what to do without ideas yet stays open until the organisers set the plan.
CREATE OR REPLACE FUNCTION public.close_poll_when_settled()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF OLD.poll_status = 'open' AND NEW.poll_status = 'open'
     AND NEW.date_confirmed AND NEW.time_confirmed
     AND (NEW.confirmed_what_option_id IS NOT NULL
          OR (NOT NEW.poll_asks_what
              AND NOT EXISTS (SELECT 1 FROM public.event_what_options o WHERE o.event_id = NEW.id))) THEN
    NEW.poll_status := 'set';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.add_poll_option_checked(_event_id uuid, _kind text, _date date, _end_date date, _start time without time zone, _end time without time zone, _title text, _user uuid, _guest uuid, _is_admin boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  _event public.events%ROWTYPE;
  _last date;
  _clean text := btrim(coalesce(_title, ''));
  _id uuid;
BEGIN
  -- The lock makes two people adding at once wait for each other, so the limits hold.
  SELECT e.* INTO _event FROM public.events e WHERE e.id = _event_id FOR UPDATE;
  IF _event.id IS NULL OR _event.poll_status IS DISTINCT FROM 'open' OR public.plan_polls_closed(_event_id) THEN
    RAISE EXCEPTION 'Voting has closed.';
  END IF;
  IF NOT _is_admin AND NOT _event.guests_can_add_options THEN
    RAISE EXCEPTION 'Only the organiser can add options to this vote.';
  END IF;

  IF _kind = 'date' THEN
    IF _event.date_confirmed THEN RAISE EXCEPTION 'The day isn''t being voted on.'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.event_date_options o WHERE o.event_id = _event_id) THEN
      RAISE EXCEPTION 'The day isn''t being voted on.';
    END IF;
    IF _date IS NULL OR _date < (now() AT TIME ZONE 'UTC')::date - 1 THEN
      RAISE EXCEPTION 'Choose a day that hasn''t passed.';
    END IF;
    IF _event.poll_deadline IS NOT NULL AND _date < _event.poll_deadline THEN
      RAISE EXCEPTION 'Choose a day after voting closes.';
    END IF;
    _last := CASE WHEN _end_date IS NOT NULL AND _end_date > _date THEN _end_date END;
    IF _end_date IS NOT NULL AND _end_date < _date THEN RAISE EXCEPTION 'The last day is before the first day.'; END IF;
    IF _last IS NOT NULL AND _last - _date >= 31 THEN RAISE EXCEPTION 'An option can cover up to 31 days.'; END IF;
    IF NOT _is_admin AND EXISTS (SELECT 1 FROM public.event_date_options o WHERE o.event_id = _event_id
        AND ((_user IS NOT NULL AND o.suggested_by = _user) OR (_guest IS NOT NULL AND o.suggested_by_guest = _guest))) THEN
      RAISE EXCEPTION 'You already added a day.';
    END IF;
    IF (SELECT count(*) FROM public.event_date_options o WHERE o.event_id = _event_id) >= 6 THEN
      RAISE EXCEPTION 'This vote already has 6 days.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.event_date_options o WHERE o.event_id = _event_id AND o.proposed_date = _date
        AND COALESCE(NULLIF(o.end_date, o.proposed_date), o.proposed_date) = COALESCE(_last, _date)) THEN
      RAISE EXCEPTION 'That day is already an option.';
    END IF;
    INSERT INTO public.event_date_options (event_id, proposed_date, end_date, suggested_by, suggested_by_guest)
    VALUES (_event_id, _date, _last, _user, _guest) RETURNING id INTO _id;

  ELSIF _kind = 'time' THEN
    IF _event.time_confirmed THEN RAISE EXCEPTION 'The time isn''t being voted on.'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.event_time_options o WHERE o.event_id = _event_id) THEN
      RAISE EXCEPTION 'The time isn''t being voted on.';
    END IF;
    IF _start IS NULL THEN RAISE EXCEPTION 'Choose a start time.'; END IF;
    IF NOT _is_admin AND EXISTS (SELECT 1 FROM public.event_time_options o WHERE o.event_id = _event_id
        AND ((_user IS NOT NULL AND o.suggested_by = _user) OR (_guest IS NOT NULL AND o.suggested_by_guest = _guest))) THEN
      RAISE EXCEPTION 'You already added a time.';
    END IF;
    IF (SELECT count(*) FROM public.event_time_options o WHERE o.event_id = _event_id) >= 6 THEN
      RAISE EXCEPTION 'This vote already has 6 times.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.event_time_options o WHERE o.event_id = _event_id
        AND o.start_time = _start AND o.end_time IS NOT DISTINCT FROM _end) THEN
      RAISE EXCEPTION 'That time is already an option.';
    END IF;
    INSERT INTO public.event_time_options (event_id, start_time, end_time, suggested_by, suggested_by_guest)
    VALUES (_event_id, _start, _end, _user, _guest) RETURNING id INTO _id;

  ELSIF _kind = 'what' THEN
    IF _event.confirmed_what_option_id IS NOT NULL THEN RAISE EXCEPTION 'What to do isn''t being voted on.'; END IF;
    -- A vote that opens without ideas still asks what to do: the group fills it in.
    IF NOT _event.poll_asks_what AND NOT EXISTS (SELECT 1 FROM public.event_what_options o WHERE o.event_id = _event_id) THEN
      RAISE EXCEPTION 'What to do isn''t being voted on.';
    END IF;
    IF char_length(_clean) < 1 OR char_length(_clean) > 80 THEN
      RAISE EXCEPTION 'An idea needs 1 to 80 characters.';
    END IF;
    IF NOT _is_admin AND EXISTS (SELECT 1 FROM public.event_what_options o WHERE o.event_id = _event_id
        AND ((_user IS NOT NULL AND o.suggested_by = _user AND o.suggested_by_guest IS NULL)
          OR (_guest IS NOT NULL AND o.suggested_by_guest = _guest))) THEN
      RAISE EXCEPTION 'You already added an idea.';
    END IF;
    IF (SELECT count(*) FROM public.event_what_options o WHERE o.event_id = _event_id) >= 8 THEN
      RAISE EXCEPTION 'This vote already has 8 ideas.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.event_what_options o WHERE o.event_id = _event_id AND lower(btrim(o.title)) = lower(_clean)) THEN
      RAISE EXCEPTION 'That idea is already an option.';
    END IF;
    -- An idea from a link guest is kept under the organiser's name, with the guest noted beside it.
    INSERT INTO public.event_what_options (event_id, title, suggested_by, suggested_by_guest)
    VALUES (_event_id, _clean, COALESCE(_user, _event.created_by), _guest) RETURNING id INTO _id;
  ELSE
    RAISE EXCEPTION 'Unknown question.';
  END IF;
  RETURN _id;
END;
$function$;

-- Makes the coming dates of a repeating plan, each a plan of its own with the chosen friends invited.
-- How far ahead depends on how often it repeats. Dates already made, or cancelled, are never made again.
CREATE OR REPLACE FUNCTION public.extend_plan_series(_series_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  _s public.plan_series%ROWTYPE;
  _today date;
  _horizon date;
  _from date;
  _day date;
  _event_id uuid;
  _made integer := 0;
BEGIN
  SELECT s.* INTO _s FROM public.plan_series s WHERE s.id = _series_id FOR UPDATE;
  IF _s.id IS NULL THEN RETURN 0; END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() <> _s.created_by THEN
    RAISE EXCEPTION 'Only the organiser can do this.' USING ERRCODE = '42501';
  END IF;
  IF _s.stopped_at IS NOT NULL THEN RETURN 0; END IF;

  SELECT (now() AT TIME ZONE p.notification_timezone)::date INTO _today FROM public.profiles p WHERE p.user_id = _s.created_by;
  IF _today IS NULL THEN RETURN 0; END IF;
  _horizon := GREATEST(_today, _s.first_day) + CASE _s.repeat
    WHEN 'daily' THEN 13 WHEN 'weekly' THEN 55 WHEN 'biweekly' THEN 83 ELSE 185 END;
  _from := COALESCE(_s.made_through + 1, _s.first_day);
  IF _from > _horizon THEN RETURN 0; END IF;

  FOR _day IN SELECT d FROM public.repeat_days(_s.first_day, _s.repeat, _s.until, _from, _horizon) AS d ORDER BY 1 LOOP
    INSERT INTO public.events (title, emoji, date, end_date, "time", end_time, location, latitude, longitude,
      link_url, link_label, created_by, series_id, repeat)
    VALUES (_s.title, _s.emoji, _day, CASE WHEN _s.span_days > 0 THEN _day + _s.span_days END,
      _s.start_time, CASE WHEN _s.start_time IS NOT NULL THEN _s.end_time END, _s.location, _s.latitude, _s.longitude,
      _s.link_url, _s.link_label, _s.created_by, _s.id, _s.repeat)
    RETURNING id INTO _event_id;

    -- Only people who are still friends with the organiser are invited, whatever the list holds.
    INSERT INTO public.event_participants (event_id, user_id, status, role)
    SELECT DISTINCT _event_id, w.id, 'pending', 'attendee'
    FROM unnest(_s.invitee_ids) AS w(id)
    WHERE w.id <> _s.created_by
      AND EXISTS (
        SELECT 1 FROM public.friends f
        WHERE f.status = 'accepted'
          AND ((f.user_id = _s.created_by AND f.friend_id = w.id) OR (f.user_id = w.id AND f.friend_id = _s.created_by))
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.user_blocks b
        WHERE (b.blocker_id = _s.created_by AND b.blocked_user_id = w.id)
           OR (b.blocker_id = w.id AND b.blocked_user_id = _s.created_by)
      );
    _made := _made + 1;
  END LOOP;

  UPDATE public.plan_series s SET made_through = _horizon WHERE s.id = _s.id;
  RETURN _made;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.extend_plan_series(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.extend_plan_series(uuid) TO authenticated, service_role;

-- Opens the vote on each date of a repeating plan when its time comes: the booked day and time are the first
-- options and friends add their own; what to do starts empty. Everyone on that date is asked for their vote once.
CREATE OR REPLACE FUNCTION public.open_series_votes(_series_id uuid DEFAULT NULL)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  _r record;
  _asks_time boolean;
  _opened integer := 0;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.plan_series s WHERE s.id = _series_id AND s.created_by = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Only the organiser can do this.' USING ERRCODE = '42501';
  END IF;

  FOR _r IN
    SELECT e.id, e.date, e.end_date, e."time" AS starts, e.end_time AS ends, e.created_by,
      s.vote_day, s.vote_time, s.vote_what, s.vote_closes_days
    FROM public.events e
    JOIN public.plan_series s ON s.id = e.series_id
    JOIN public.profiles p ON p.user_id = s.created_by
    WHERE s.stopped_at IS NULL
      AND (s.vote_day OR s.vote_time OR s.vote_what)
      AND (_series_id IS NULL OR s.id = _series_id)
      AND e.poll_status IS NULL
      AND e.date IS NOT NULL AND e.date_confirmed AND e.time_confirmed
      AND (now() AT TIME ZONE p.notification_timezone)::date
          BETWEEN e.date - s.vote_opens_days AND e.date - s.vote_closes_days
    FOR UPDATE OF e
  LOOP
    _asks_time := _r.vote_time AND _r.starts IS NOT NULL;
    CONTINUE WHEN NOT (_r.vote_day OR _asks_time OR _r.vote_what);

    UPDATE public.events e SET
      poll_status = 'open',
      poll_deadline = _r.date - _r.vote_closes_days,
      guests_can_add_options = true,
      date_confirmed = NOT _r.vote_day,
      time_confirmed = NOT _asks_time,
      poll_asks_what = _r.vote_what,
      what_multi_choice = true
    WHERE e.id = _r.id;

    IF _r.vote_day THEN
      INSERT INTO public.event_date_options (event_id, proposed_date, end_date, suggested_by)
      VALUES (_r.id, _r.date, CASE WHEN _r.end_date > _r.date THEN _r.end_date END, _r.created_by);
    END IF;
    IF _asks_time THEN
      INSERT INTO public.event_time_options (event_id, start_time, end_time, suggested_by)
      VALUES (_r.id, _r.starts, _r.ends, _r.created_by);
    END IF;

    INSERT INTO public.activity_feed (user_id, type, event_id, source_user_id, dedupe_key)
    SELECT p.user_id, 'date_poll_invite', _r.id, _r.created_by, 'series_vote:' || _r.id || ':' || p.user_id
    FROM public.event_participants p
    WHERE p.event_id = _r.id AND p.status <> 'declined' AND p.user_id <> _r.created_by
    ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;

    _opened := _opened + 1;
  END LOOP;
  RETURN _opened;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.open_series_votes(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.open_series_votes(uuid) TO authenticated, service_role;

-- Stops a repeating plan from the chosen date on: later dates are removed, this one and earlier ones stay as plain plans.
CREATE OR REPLACE FUNCTION public.stop_plan_series(_event_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  _me uuid := auth.uid();
  _series uuid;
  _day date;
  _owner uuid;
  _ids uuid[];
BEGIN
  SELECT e.series_id, e.date, e.created_by INTO _series, _day, _owner FROM public.events e WHERE e.id = _event_id;
  IF _me IS NULL OR _owner IS DISTINCT FROM _me THEN
    RAISE EXCEPTION 'Only the organiser can stop a repeating plan.' USING ERRCODE = '42501';
  END IF;
  IF _series IS NULL THEN RETURN 0; END IF;

  UPDATE public.plan_series s SET stopped_at = now() WHERE s.id = _series AND s.stopped_at IS NULL;
  _ids := ARRAY(SELECT e.id FROM public.events e WHERE e.series_id = _series AND e.id <> _event_id AND e.date > _day);
  DELETE FROM public.event_what_options o WHERE o.event_id = ANY (_ids);
  DELETE FROM public.event_invite_links l WHERE l.event_id = ANY (_ids);
  DELETE FROM public.events e WHERE e.id = ANY (_ids);
  UPDATE public.events e SET repeat = NULL WHERE e.series_id = _series AND e.repeat IS NOT NULL;
  RETURN COALESCE(cardinality(_ids), 0);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.stop_plan_series(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.stop_plan_series(uuid) TO authenticated, service_role;

-- The hourly job also keeps repeating plans topped up and opens their votes. A problem there never stops reminders.
CREATE OR REPLACE FUNCTION public.generate_due_notifications()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE total integer := 0; _series uuid;
BEGIN
  BEGIN
    FOR _series IN SELECT s.id FROM public.plan_series s
      WHERE s.stopped_at IS NULL AND (s.until IS NULL OR s.made_through IS NULL OR s.made_through < s.until)
    LOOP
      PERFORM public.extend_plan_series(_series);
    END LOOP;
    PERFORM public.open_series_votes(NULL);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'repeating plans not updated: %', SQLERRM;
  END;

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
