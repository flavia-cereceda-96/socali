-- A question is part of a poll when it has at least one option (a question always keeps one). A new day, time or
-- idea is refused for a question the poll doesn't ask, so a vote on the day can't grow a vote on the time.
CREATE OR REPLACE FUNCTION public.add_poll_option_checked(
  _event_id uuid, _kind text, _date date, _end_date date, _start time, _end time, _title text,
  _user uuid, _guest uuid, _is_admin boolean
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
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
    IF NOT EXISTS (SELECT 1 FROM public.event_what_options o WHERE o.event_id = _event_id) THEN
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
$$;
