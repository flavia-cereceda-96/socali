-- Polls in two phases: the group votes first (poll_status 'open'), then people say if they're going ('set').
-- Plans without a poll status (null) keep behaving exactly as before.
ALTER TABLE public.events
  ADD COLUMN poll_status text CHECK (poll_status IN ('open', 'set')),
  ADD COLUMN guests_can_add_options boolean NOT NULL DEFAULT false,
  ADD COLUMN poll_remind_day_before boolean NOT NULL DEFAULT true,
  ADD COLUMN poll_remind_closing_day boolean NOT NULL DEFAULT true;

ALTER TABLE public.event_link_guests ADD COLUMN voted_at timestamptz;
ALTER TABLE public.event_link_guests DROP CONSTRAINT event_link_guests_status_check;
ALTER TABLE public.event_link_guests
  ADD CONSTRAINT event_link_guests_status_check CHECK (status IN ('confirmed', 'declined', 'pending'));

ALTER TABLE public.event_date_options
  ADD COLUMN suggested_by uuid,
  ADD COLUMN suggested_by_guest uuid REFERENCES public.event_link_guests(id) ON DELETE SET NULL;
ALTER TABLE public.event_time_options
  ADD COLUMN suggested_by uuid,
  ADD COLUMN suggested_by_guest uuid REFERENCES public.event_link_guests(id) ON DELETE SET NULL;
ALTER TABLE public.event_what_options
  ADD COLUMN suggested_by_guest uuid REFERENCES public.event_link_guests(id) ON DELETE SET NULL;
CREATE INDEX event_date_options_suggested_by_guest_idx ON public.event_date_options (suggested_by_guest);
CREATE INDEX event_time_options_suggested_by_guest_idx ON public.event_time_options (suggested_by_guest);
CREATE INDEX event_what_options_suggested_by_guest_idx ON public.event_what_options (suggested_by_guest);

-- Who has sent their votes, so "None of these" on every question still counts as having voted.
CREATE TABLE public.event_poll_voters (
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  voted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, user_id)
);
CREATE INDEX event_poll_voters_user_id_idx ON public.event_poll_voters (user_id);
GRANT SELECT ON public.event_poll_voters TO authenticated;
GRANT ALL ON public.event_poll_voters TO service_role;
ALTER TABLE public.event_poll_voters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "People on the plan can see who voted" ON public.event_poll_voters FOR SELECT TO authenticated
  USING (public.is_event_creator(event_id, (select auth.uid())) OR public.is_event_participant(event_id, (select auth.uid())));

CREATE FUNCTION public.plan_poll_open(_event_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT COALESCE((SELECT e.poll_status = 'open' FROM public.events e WHERE e.id = _event_id), false) $$;
REVOKE ALL ON FUNCTION public.plan_poll_open(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.plan_poll_open(uuid) TO anon, authenticated, service_role;

-- Nobody is "going" while the group is still voting. The organiser's own attendance lives on the plan itself.
CREATE FUNCTION public.refuse_going_while_voting()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NEW.status <> 'confirmed' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'confirmed' THEN
      RETURN NEW;
    END IF;
  END IF;
  IF NOT public.plan_poll_open(NEW.event_id) THEN
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME = 'event_participants' THEN
    IF public.is_event_creator(NEW.event_id, NEW.user_id) THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'The group is still voting. You can say you''re going once the plan is set.';
END;
$$;
CREATE TRIGGER refuse_going_while_voting BEFORE INSERT OR UPDATE ON public.event_participants
  FOR EACH ROW EXECUTE FUNCTION public.refuse_going_while_voting();
CREATE TRIGGER refuse_going_while_voting BEFORE INSERT OR UPDATE ON public.event_link_guests
  FOR EACH ROW EXECUTE FUNCTION public.refuse_going_while_voting();

-- Someone taken off a plan no longer counts as having voted.
CREATE FUNCTION public.forget_poll_voter()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.event_poll_voters v WHERE v.event_id = OLD.event_id AND v.user_id = OLD.user_id;
  RETURN OLD;
END;
$$;
CREATE TRIGGER forget_poll_voter AFTER DELETE ON public.event_participants
  FOR EACH ROW EXECUTE FUNCTION public.forget_poll_voter();

-- A vote written straight to the vote tables (the live website, older phone builds) also counts as having voted.
CREATE FUNCTION public.note_poll_vote()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  _event_id uuid;
BEGIN
  IF TG_TABLE_NAME = 'event_date_votes' THEN
    SELECT o.event_id INTO _event_id FROM public.event_date_options o WHERE o.id = NEW.date_option_id;
  ELSIF TG_TABLE_NAME = 'event_time_votes' THEN
    SELECT o.event_id INTO _event_id FROM public.event_time_options o WHERE o.id = NEW.time_option_id;
  ELSE
    SELECT o.event_id INTO _event_id FROM public.event_what_options o WHERE o.id = NEW.what_option_id;
  END IF;
  IF _event_id IS NOT NULL AND public.plan_poll_open(_event_id) THEN
    INSERT INTO public.event_poll_voters (event_id, user_id) VALUES (_event_id, NEW.user_id)
    ON CONFLICT (event_id, user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER note_poll_vote AFTER INSERT OR UPDATE ON public.event_date_votes
  FOR EACH ROW EXECUTE FUNCTION public.note_poll_vote();
CREATE TRIGGER note_poll_vote AFTER INSERT OR UPDATE ON public.event_time_votes
  FOR EACH ROW EXECUTE FUNCTION public.note_poll_vote();
CREATE TRIGGER note_poll_vote AFTER INSERT OR UPDATE ON public.event_what_votes
  FOR EACH ROW EXECUTE FUNCTION public.note_poll_vote();

-- While a poll is open, options from people who aren't organising go through add_poll_option, which checks the rules.
CREATE FUNCTION public.refuse_direct_poll_options()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon')
     AND public.plan_poll_open(NEW.event_id)
     AND NOT public.is_event_admin(NEW.event_id, auth.uid()) THEN
    RAISE EXCEPTION 'Options are added from the vote itself.';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER refuse_direct_poll_options BEFORE INSERT ON public.event_date_options
  FOR EACH ROW EXECUTE FUNCTION public.refuse_direct_poll_options();
CREATE TRIGGER refuse_direct_poll_options BEFORE INSERT ON public.event_time_options
  FOR EACH ROW EXECUTE FUNCTION public.refuse_direct_poll_options();
CREATE TRIGGER refuse_direct_poll_options BEFORE INSERT ON public.event_what_options
  FOR EACH ROW EXECUTE FUNCTION public.refuse_direct_poll_options();

-- Older screens settle one question at a time. Once nothing is left to vote on, the poll is set.
CREATE FUNCTION public.close_poll_when_settled()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF OLD.poll_status = 'open' AND NEW.poll_status = 'open'
     AND NEW.date_confirmed AND NEW.time_confirmed
     AND (NEW.confirmed_what_option_id IS NOT NULL
          OR NOT EXISTS (SELECT 1 FROM public.event_what_options o WHERE o.event_id = NEW.id)) THEN
    NEW.poll_status := 'set';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER close_poll_when_settled BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.close_poll_when_settled();

-- How many votes each option has. On a plan with a poll status, votes of people who declined don't count.
CREATE FUNCTION public.poll_option_votes(_event_id uuid)
RETURNS TABLE(kind text, option_id uuid, votes integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH ev AS (SELECT e.id, e.created_by, e.poll_status FROM public.events e WHERE e.id = _event_id),
  counted AS (
    SELECT ev.created_by AS user_id FROM ev
    UNION
    SELECT p.user_id FROM public.event_participants p JOIN ev ON ev.id = p.event_id WHERE p.status <> 'declined'
  ),
  ballots AS (
    SELECT 'date'::text AS kind, v.date_option_id AS option_id
    FROM public.event_date_votes v JOIN public.event_date_options o ON o.id = v.date_option_id JOIN ev ON ev.id = o.event_id
    WHERE v.vote = 'yes' AND (ev.poll_status IS NULL OR v.user_id IN (SELECT c.user_id FROM counted c))
    UNION ALL
    SELECT 'time', v.time_option_id
    FROM public.event_time_votes v JOIN public.event_time_options o ON o.id = v.time_option_id JOIN ev ON ev.id = o.event_id
    WHERE v.vote = 'yes' AND (ev.poll_status IS NULL OR v.user_id IN (SELECT c.user_id FROM counted c))
    UNION ALL
    SELECT 'what', v.what_option_id
    FROM public.event_what_votes v JOIN public.event_what_options o ON o.id = v.what_option_id JOIN ev ON ev.id = o.event_id
    WHERE v.vote = 'yes' AND (ev.poll_status IS NULL OR v.user_id IN (SELECT c.user_id FROM counted c))
    UNION ALL
    SELECT v.kind, v.option_id
    FROM public.event_link_guest_votes v JOIN public.event_link_guests g ON g.id = v.guest_id JOIN ev ON ev.id = g.event_id
    WHERE g.status <> 'declined'
  )
  SELECT b.kind, b.option_id, count(*)::integer FROM ballots b GROUP BY b.kind, b.option_id
$$;
REVOKE ALL ON FUNCTION public.poll_option_votes(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.poll_option_votes(uuid) TO service_role;

-- The same counts, for people on the plan.
CREATE FUNCTION public.plan_poll_votes(_event_id uuid)
RETURNS TABLE(kind text, option_id uuid, votes integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT c.kind, c.option_id, c.votes FROM public.poll_option_votes(_event_id) c
  WHERE public.is_event_creator(_event_id, auth.uid()) OR public.is_event_participant(_event_id, auth.uid())
$$;
REVOKE ALL ON FUNCTION public.plan_poll_votes(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_poll_votes(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.plan_link_guest_votes(_event_id uuid)
RETURNS TABLE(kind text, option_id uuid, votes integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT v.kind, v.option_id, count(*)::integer
  FROM public.event_link_guest_votes v
  JOIN public.event_link_guests g ON g.id = v.guest_id
  WHERE g.event_id = _event_id
    AND g.status <> 'declined'
    AND (public.is_event_creator(_event_id, auth.uid()) OR public.is_event_participant(_event_id, auth.uid()))
  GROUP BY v.kind, v.option_id
$$;

-- "5 of 8 voted" for people on the plan: the people are guests who haven't declined, link guests who voted, and
-- the organiser once they voted. Organisers also get who is missing and everyone's choices without names.
CREATE FUNCTION public.plan_poll_progress(_event_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH ev AS (
    SELECT e.id, e.created_by FROM public.events e
    WHERE e.id = _event_id
      AND (e.created_by = auth.uid() OR public.is_event_participant(e.id, auth.uid()))
  ),
  people AS (
    SELECT p.user_id FROM public.event_participants p JOIN ev ON ev.id = p.event_id
    WHERE p.status <> 'declined' AND p.user_id <> ev.created_by
  ),
  voters AS (
    SELECT v.user_id, v.voted_at FROM public.event_poll_voters v JOIN ev ON ev.id = v.event_id
    WHERE v.user_id = ev.created_by OR v.user_id IN (SELECT p.user_id FROM people p)
  ),
  link AS (
    SELECT g.id FROM public.event_link_guests g JOIN ev ON ev.id = g.event_id
    WHERE g.voted_at IS NOT NULL AND g.status <> 'declined'
  ),
  ballots AS (
    SELECT jsonb_build_object(
      'd', to_jsonb(ARRAY(SELECT v.date_option_id FROM public.event_date_votes v JOIN public.event_date_options o ON o.id = v.date_option_id
                 WHERE o.event_id = _event_id AND v.user_id = voters.user_id AND v.vote = 'yes')),
      't', to_jsonb(ARRAY(SELECT v.time_option_id FROM public.event_time_votes v JOIN public.event_time_options o ON o.id = v.time_option_id
                 WHERE o.event_id = _event_id AND v.user_id = voters.user_id AND v.vote = 'yes')),
      'w', to_jsonb(ARRAY(SELECT v.what_option_id FROM public.event_what_votes v JOIN public.event_what_options o ON o.id = v.what_option_id
                 WHERE o.event_id = _event_id AND v.user_id = voters.user_id AND v.vote = 'yes'))
    ) AS b FROM voters
    UNION ALL
    SELECT jsonb_build_object(
      'd', to_jsonb(ARRAY(SELECT v.option_id FROM public.event_link_guest_votes v WHERE v.guest_id = link.id AND v.kind = 'date')),
      't', to_jsonb(ARRAY(SELECT v.option_id FROM public.event_link_guest_votes v WHERE v.guest_id = link.id AND v.kind = 'time')),
      'w', to_jsonb(ARRAY(SELECT v.option_id FROM public.event_link_guest_votes v WHERE v.guest_id = link.id AND v.kind = 'what'))
    ) FROM link
  )
  SELECT jsonb_build_object(
    'voted', (SELECT count(*) FROM voters) + (SELECT count(*) FROM link),
    'people', (SELECT count(*) FROM people) + (SELECT count(*) FROM link)
      + (SELECT count(*) FROM voters v WHERE v.user_id = ev.created_by),
    'linkVoters', (SELECT count(*) FROM link),
    'iVoted', EXISTS (SELECT 1 FROM voters v WHERE v.user_id = auth.uid()),
    'voterIds', COALESCE((SELECT jsonb_agg(v.user_id ORDER BY v.voted_at, v.user_id) FROM voters v), '[]'::jsonb),
    'missingIds', CASE WHEN public.is_event_admin(ev.id, auth.uid()) THEN COALESCE((
        SELECT jsonb_agg(p.user_id ORDER BY p.user_id) FROM people p
        WHERE p.user_id NOT IN (SELECT v.user_id FROM voters v)), '[]'::jsonb) ELSE '[]'::jsonb END,
    'ballots', CASE WHEN public.is_event_admin(ev.id, auth.uid())
      THEN COALESCE((SELECT jsonb_agg(ballots.b) FROM ballots), '[]'::jsonb) ELSE '[]'::jsonb END
  )
  FROM ev
$$;
REVOKE ALL ON FUNCTION public.plan_poll_progress(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_poll_progress(uuid) TO authenticated, service_role;

-- One place that checks every rule for a new option. Not callable from outside; the functions below use it.
CREATE FUNCTION public.add_poll_option_checked(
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
REVOKE ALL ON FUNCTION public.add_poll_option_checked(uuid, text, date, date, time, time, text, uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_poll_option_checked(uuid, text, date, date, time, time, text, uuid, uuid, boolean) TO service_role;

CREATE FUNCTION public.add_poll_option(
  _event_id uuid, _kind text, _date date DEFAULT NULL, _end_date date DEFAULT NULL,
  _start_time time DEFAULT NULL, _end_time time DEFAULT NULL, _title text DEFAULT NULL
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL
     OR NOT (public.is_event_creator(_event_id, auth.uid()) OR public.is_event_participant(_event_id, auth.uid())) THEN
    RAISE EXCEPTION 'Only people on the plan can add options.' USING ERRCODE = '42501';
  END IF;
  RETURN public.add_poll_option_checked(_event_id, _kind, _date, _end_date, _start_time, _end_time, _title,
    auth.uid(), NULL, public.is_event_admin(_event_id, auth.uid()));
END;
$$;
REVOKE ALL ON FUNCTION public.add_poll_option(uuid, text, date, date, time, time, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_poll_option(uuid, text, date, date, time, time, text) TO authenticated, service_role;

-- Organisers remove any option while the poll is open; the person who added one removes their own while voting runs.
CREATE FUNCTION public.remove_poll_option(_kind text, _option_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  _event_id uuid;
  _by uuid;
  _left integer;
  _admin boolean;
BEGIN
  IF _kind = 'date' THEN
    SELECT o.event_id, o.suggested_by INTO _event_id, _by FROM public.event_date_options o WHERE o.id = _option_id;
  ELSIF _kind = 'time' THEN
    SELECT o.event_id, o.suggested_by INTO _event_id, _by FROM public.event_time_options o WHERE o.id = _option_id;
  ELSIF _kind = 'what' THEN
    SELECT o.event_id, CASE WHEN o.suggested_by_guest IS NULL THEN o.suggested_by END INTO _event_id, _by
    FROM public.event_what_options o WHERE o.id = _option_id;
  END IF;
  IF _event_id IS NULL THEN
    RETURN false;
  END IF;
  PERFORM 1 FROM public.events e WHERE e.id = _event_id FOR UPDATE;
  _admin := auth.uid() IS NOT NULL AND public.is_event_admin(_event_id, auth.uid());
  IF NOT public.plan_poll_open(_event_id) THEN
    RAISE EXCEPTION 'Voting has closed.';
  END IF;
  IF NOT _admin AND (auth.uid() IS NULL OR _by IS DISTINCT FROM auth.uid()) THEN
    RAISE EXCEPTION 'Only the organisers or the person who added it can remove this.' USING ERRCODE = '42501';
  END IF;
  IF NOT _admin AND public.plan_polls_closed(_event_id) THEN
    RAISE EXCEPTION 'Voting has closed.';
  END IF;
  IF _kind = 'date' THEN
    SELECT count(*) INTO _left FROM public.event_date_options o WHERE o.event_id = _event_id;
  ELSIF _kind = 'time' THEN
    SELECT count(*) INTO _left FROM public.event_time_options o WHERE o.event_id = _event_id;
  ELSE
    SELECT count(*) INTO _left FROM public.event_what_options o WHERE o.event_id = _event_id;
  END IF;
  IF _left <= 1 THEN
    RAISE EXCEPTION 'A question needs at least one option.';
  END IF;
  DELETE FROM public.event_link_guest_votes v WHERE v.kind = _kind AND v.option_id = _option_id;
  IF _kind = 'date' THEN
    DELETE FROM public.event_date_options o WHERE o.id = _option_id;
  ELSIF _kind = 'time' THEN
    DELETE FROM public.event_time_options o WHERE o.id = _option_id;
  ELSE
    DELETE FROM public.event_what_options o WHERE o.id = _option_id;
  END IF;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.remove_poll_option(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_poll_option(text, uuid) TO authenticated, service_role;

-- Someone on the plan sends all their votes at once. True the first time, false when they change them.
CREATE FUNCTION public.send_poll_votes(
  _event_id uuid, _date_ids uuid[] DEFAULT '{}', _time_ids uuid[] DEFAULT '{}', _what_ids uuid[] DEFAULT '{}'
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  _me uuid := auth.uid();
  _event public.events%ROWTYPE;
  _first boolean;
BEGIN
  IF _me IS NULL THEN
    RAISE EXCEPTION 'Not signed in' USING ERRCODE = '42501';
  END IF;
  SELECT e.* INTO _event FROM public.events e WHERE e.id = _event_id FOR SHARE;
  IF _event.id IS NULL OR NOT (_event.created_by = _me OR public.is_event_participant(_event_id, _me)) THEN
    RAISE EXCEPTION 'Only people on the plan can vote.' USING ERRCODE = '42501';
  END IF;
  IF _event.poll_status IS DISTINCT FROM 'open' OR public.plan_polls_closed(_event_id) THEN
    RAISE EXCEPTION 'Voting has closed.';
  END IF;
  _first := NOT EXISTS (SELECT 1 FROM public.event_poll_voters v WHERE v.event_id = _event_id AND v.user_id = _me);

  DELETE FROM public.event_date_votes v USING public.event_date_options o
    WHERE v.date_option_id = o.id AND o.event_id = _event_id AND v.user_id = _me;
  DELETE FROM public.event_time_votes v USING public.event_time_options o
    WHERE v.time_option_id = o.id AND o.event_id = _event_id AND v.user_id = _me;
  DELETE FROM public.event_what_votes v USING public.event_what_options o
    WHERE v.what_option_id = o.id AND o.event_id = _event_id AND v.user_id = _me;

  IF NOT _event.date_confirmed THEN
    INSERT INTO public.event_date_votes (date_option_id, user_id, vote)
    SELECT o.id, _me, 'yes' FROM public.event_date_options o
    WHERE o.event_id = _event_id AND o.id = ANY (COALESCE(_date_ids, '{}'));
  END IF;
  IF NOT _event.time_confirmed THEN
    INSERT INTO public.event_time_votes (time_option_id, user_id, vote)
    SELECT o.id, _me, 'yes' FROM public.event_time_options o
    WHERE o.event_id = _event_id AND o.id = ANY (COALESCE(_time_ids, '{}'));
  END IF;
  IF _event.confirmed_what_option_id IS NULL THEN
    INSERT INTO public.event_what_votes (what_option_id, user_id, vote)
    SELECT o.id, _me, 'yes' FROM public.event_what_options o
    WHERE o.event_id = _event_id AND o.id = ANY (COALESCE(_what_ids, '{}'))
    ORDER BY array_position(_what_ids, o.id)
    LIMIT CASE WHEN _event.what_multi_choice THEN 50 ELSE 1 END;
  END IF;

  INSERT INTO public.event_poll_voters (event_id, user_id) VALUES (_event_id, _me)
  ON CONFLICT (event_id, user_id) DO UPDATE SET voted_at = now();
  -- Someone who said they can't make it and votes after all is back in, still to answer.
  UPDATE public.event_participants p SET status = 'pending'
    WHERE p.event_id = _event_id AND p.user_id = _me AND p.status = 'declined';
  RETURN _first;
END;
$$;
REVOKE ALL ON FUNCTION public.send_poll_votes(uuid, uuid[], uuid[], uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_poll_votes(uuid, uuid[], uuid[], uuid[]) TO authenticated, service_role;

-- A visitor's votes, saved with their name, plus the options they added on their page, all in one go.
-- On a plan with an open poll they are "to answer", never going. Without a poll status it works as before.
CREATE FUNCTION public.send_invite_poll_votes(
  _token uuid, _name text, _guest_key uuid DEFAULT NULL,
  _date_ids uuid[] DEFAULT '{}', _time_ids uuid[] DEFAULT '{}', _what_ids uuid[] DEFAULT '{}',
  _new_options jsonb DEFAULT '[]'
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  _event public.events%ROWTYPE;
  _clean text := btrim(coalesce(_name, ''));
  _status text;
  _key uuid;
  _guest_id uuid;
  _new jsonb;
  _added uuid;
BEGIN
  SELECT e.* INTO _event
  FROM public.event_invite_links l JOIN public.events e ON e.id = l.event_id
  WHERE l.token = _token LIMIT 1;
  IF _event.id IS NULL THEN
    RAISE EXCEPTION 'This invite isn''t available.';
  END IF;
  IF _event.poll_status = 'set' OR public.plan_polls_closed(_event.id) THEN
    RAISE EXCEPTION 'Voting has closed.';
  END IF;
  IF char_length(_clean) < 1 OR char_length(_clean) > 40 THEN
    RAISE EXCEPTION 'Please add your name (up to 40 characters).';
  END IF;
  _status := CASE WHEN _event.poll_status = 'open' THEN 'pending' ELSE 'confirmed' END;

  IF _guest_key IS NOT NULL THEN
    UPDATE public.event_link_guests g
      SET name = _clean, status = _status, voted_at = now(), updated_at = now()
      WHERE g.guest_key = _guest_key AND g.event_id = _event.id
      RETURNING g.id, g.guest_key INTO _guest_id, _key;
  END IF;
  IF _guest_id IS NULL THEN
    IF (SELECT count(*) FROM public.event_link_guests g WHERE g.event_id = _event.id) >= 100 THEN
      RAISE EXCEPTION 'This plan can''t take more answers through the link.';
    END IF;
    INSERT INTO public.event_link_guests (event_id, name, status, voted_at)
    VALUES (_event.id, _clean, _status, now())
    RETURNING id, guest_key INTO _guest_id, _key;
  END IF;

  DELETE FROM public.event_link_guest_votes v WHERE v.guest_id = _guest_id;

  IF NOT _event.date_confirmed THEN
    INSERT INTO public.event_link_guest_votes (guest_id, kind, option_id)
    SELECT _guest_id, 'date', o.id FROM public.event_date_options o
    WHERE o.event_id = _event.id AND o.id = ANY (COALESCE(_date_ids, '{}'));
  END IF;
  IF NOT _event.time_confirmed THEN
    INSERT INTO public.event_link_guest_votes (guest_id, kind, option_id)
    SELECT _guest_id, 'time', o.id FROM public.event_time_options o
    WHERE o.event_id = _event.id AND o.id = ANY (COALESCE(_time_ids, '{}'));
  END IF;
  IF _event.confirmed_what_option_id IS NULL THEN
    INSERT INTO public.event_link_guest_votes (guest_id, kind, option_id)
    SELECT _guest_id, 'what', o.id FROM public.event_what_options o
    WHERE o.event_id = _event.id AND o.id = ANY (COALESCE(_what_ids, '{}'))
    ORDER BY array_position(_what_ids, o.id)
    LIMIT CASE WHEN _event.what_multi_choice THEN 50 ELSE 1 END;
  END IF;

  -- Options the visitor added on their page: saved now, and ticked for them. Any refusal undoes the whole send.
  IF jsonb_typeof(_new_options) = 'array' AND jsonb_array_length(_new_options) > 3 THEN
    RAISE EXCEPTION 'You can add one option per question.';
  END IF;
  FOR _new IN SELECT x FROM jsonb_array_elements(CASE WHEN jsonb_typeof(_new_options) = 'array' THEN _new_options ELSE '[]'::jsonb END) x LOOP
    _added := public.add_poll_option_checked(
      _event.id, _new->>'kind',
      NULLIF(_new->>'date', '')::date, NULLIF(_new->>'endDate', '')::date,
      NULLIF(_new->>'startTime', '')::time, NULLIF(_new->>'endTime', '')::time,
      _new->>'title', NULL, _guest_id, false);
    IF _new->>'kind' = 'what' AND NOT _event.what_multi_choice THEN
      DELETE FROM public.event_link_guest_votes v WHERE v.guest_id = _guest_id AND v.kind = 'what';
    END IF;
    INSERT INTO public.event_link_guest_votes (guest_id, kind, option_id) VALUES (_guest_id, _new->>'kind', _added);
  END LOOP;
  RETURN _key;
END;
$$;
REVOKE ALL ON FUNCTION public.send_invite_poll_votes(uuid, text, uuid, uuid[], uuid[], uuid[], jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.send_invite_poll_votes(uuid, text, uuid, uuid[], uuid[], uuid[], jsonb) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.vote_on_invite_as_guest(
  _token uuid, _name text, _guest_key uuid DEFAULT NULL,
  _date_ids uuid[] DEFAULT '{}', _time_ids uuid[] DEFAULT '{}', _what_ids uuid[] DEFAULT '{}'
)
RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path = ''
AS $$ SELECT public.send_invite_poll_votes(_token, _name, _guest_key, _date_ids, _time_ids, _what_ids, '[]'::jsonb) $$;

-- The organisers settle every question at once. One notice per person, and everyone stays "to answer".
CREATE FUNCTION public.set_plan_from_poll(
  _event_id uuid, _date_option_id uuid DEFAULT NULL, _time_option_id uuid DEFAULT NULL, _what_option_id uuid DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  _me uuid := auth.uid();
  _event public.events%ROWTYPE;
  _d public.event_date_options%ROWTYPE;
  _t public.event_time_options%ROWTYPE;
  _progress jsonb;
  _has_what boolean;
BEGIN
  IF _me IS NULL OR NOT public.is_event_admin(_event_id, _me) THEN
    RAISE EXCEPTION 'Only the organisers can set the plan.' USING ERRCODE = '42501';
  END IF;
  SELECT e.* INTO _event FROM public.events e WHERE e.id = _event_id FOR UPDATE;
  IF _event.poll_status IS DISTINCT FROM 'open' THEN
    RAISE EXCEPTION 'This plan has no open vote.';
  END IF;
  _progress := public.plan_poll_progress(_event_id);

  IF NOT _event.date_confirmed THEN
    SELECT o.* INTO _d FROM public.event_date_options o WHERE o.id = _date_option_id AND o.event_id = _event_id;
    IF _d.id IS NULL THEN RAISE EXCEPTION 'Choose a day first.'; END IF;
  END IF;
  IF NOT _event.time_confirmed THEN
    SELECT o.* INTO _t FROM public.event_time_options o WHERE o.id = _time_option_id AND o.event_id = _event_id;
    IF _t.id IS NULL THEN RAISE EXCEPTION 'Choose a time first.'; END IF;
  END IF;
  _has_what := _event.confirmed_what_option_id IS NULL
    AND EXISTS (SELECT 1 FROM public.event_what_options o WHERE o.event_id = _event_id);
  IF _has_what AND NOT EXISTS (SELECT 1 FROM public.event_what_options o WHERE o.id = _what_option_id AND o.event_id = _event_id) THEN
    RAISE EXCEPTION 'Choose what to do first.';
  END IF;

  UPDATE public.events e SET
    date = CASE WHEN _d.id IS NOT NULL THEN _d.proposed_date ELSE e.date END,
    end_date = CASE WHEN _d.id IS NOT NULL THEN (CASE WHEN _d.end_date > _d.proposed_date THEN _d.end_date END) ELSE e.end_date END,
    "time" = CASE WHEN _t.id IS NOT NULL THEN _t.start_time
                  WHEN _d.id IS NOT NULL AND _d.start_time IS NOT NULL THEN _d.start_time ELSE e."time" END,
    end_time = CASE WHEN _t.id IS NOT NULL THEN _t.end_time
                    WHEN _d.id IS NOT NULL AND _d.start_time IS NOT NULL THEN _d.end_time ELSE e.end_time END,
    confirmed_what_option_id = CASE WHEN _has_what THEN _what_option_id ELSE e.confirmed_what_option_id END,
    date_confirmed = true,
    time_confirmed = true,
    poll_status = 'set'
  WHERE e.id = _event_id;

  INSERT INTO public.activity_feed (user_id, type, event_id, source_user_id)
  SELECT who.user_id, 'plan_set', _event_id, _me
  FROM (
    SELECT p.user_id FROM public.event_participants p WHERE p.event_id = _event_id AND p.status <> 'declined'
    UNION
    SELECT _event.created_by
  ) who
  WHERE who.user_id <> _me;

  RETURN jsonb_build_object('voted', _progress->'voted', 'people', _progress->'people');
END;
$$;
REVOKE ALL ON FUNCTION public.set_plan_from_poll(uuid, uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_plan_from_poll(uuid, uuid, uuid, uuid) TO authenticated, service_role;

-- Joining by link while the group votes makes someone "to answer", never going.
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

  -- Someone who blocked the organiser, or was blocked by them, cannot join through a link.
  IF EXISTS (
    SELECT 1 FROM public.user_blocks b
    WHERE (b.blocker_id = _creator_id AND b.blocked_user_id = _user_id)
       OR (b.blocker_id = _user_id AND b.blocked_user_id = _creator_id)
  ) THEN
    RAISE EXCEPTION 'This invite isn''t available.';
  END IF;

  IF _status = 'confirmed' AND public.plan_poll_open(_event_id) THEN
    _status := 'pending';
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

-- Coming back by voting is not a changed answer the organiser needs to hear about.
CREATE OR REPLACE FUNCTION public.notify_event_creator_on_rsvp_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _creator_id uuid;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status IN ('confirmed', 'declined', 'pending')
       AND NOT (NEW.status = 'pending' AND public.plan_poll_open(NEW.event_id)) THEN
      SELECT created_by INTO _creator_id
      FROM public.events
      WHERE id = NEW.event_id;

      IF _creator_id IS NOT NULL AND _creator_id <> NEW.user_id THEN
        INSERT INTO public.activity_feed (user_id, type, event_id, source_user_id, is_read)
        VALUES (_creator_id, 'rsvp_' || NEW.status, NEW.event_id, NEW.user_id, false);
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

-- While the group votes, a nudge goes to people who haven't voted and asks for their vote.
CREATE OR REPLACE FUNCTION public.nudge_plan_guests(_event_id uuid, _user_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS TABLE(nudged_user_id uuid)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_event_admin(_event_id, auth.uid()) THEN
    RAISE EXCEPTION 'Only organisers can nudge guests' USING ERRCODE = '42501';
  END IF;
  IF public.plan_poll_open(_event_id) THEN
    RETURN QUERY
    INSERT INTO public.activity_feed AS a (user_id, type, event_id, source_user_id)
    SELECT p.user_id, 'vote_nudge', _event_id, auth.uid()
    FROM public.event_participants p
    WHERE p.event_id = _event_id
      AND p.status <> 'declined'
      AND p.user_id <> auth.uid()
      AND (_user_ids IS NULL OR p.user_id = ANY(_user_ids))
      AND NOT EXISTS (SELECT 1 FROM public.event_poll_voters v WHERE v.event_id = _event_id AND v.user_id = p.user_id)
      AND NOT EXISTS (
        SELECT 1 FROM public.activity_feed n
        WHERE n.type IN ('rsvp_nudge', 'vote_nudge') AND n.event_id = _event_id AND n.user_id = p.user_id
          AND n.created_at > now() - interval '1 hour'
      )
    RETURNING a.user_id;
    RETURN;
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
      WHERE n.type IN ('rsvp_nudge', 'vote_nudge') AND n.event_id = _event_id AND n.user_id = p.user_id
        AND n.created_at > now() - interval '1 hour'
    )
  RETURNING a.user_id;
END $function$;

CREATE OR REPLACE FUNCTION public.recently_nudged_guests(_event_id uuid)
 RETURNS TABLE(nudged_user_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT DISTINCT n.user_id FROM public.activity_feed n
  WHERE auth.uid() IS NOT NULL AND public.is_event_admin(_event_id, auth.uid())
    AND n.type IN ('rsvp_nudge', 'vote_nudge') AND n.event_id = _event_id AND n.created_at > now() - interval '1 hour'
$function$;

-- What the invite page shows of a plan's poll: options and counts, never who voted.
CREATE OR REPLACE FUNCTION public.get_invite_polls(_token uuid, _guest_key uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH plan AS (
    SELECT e.id, e.created_by, e.date_confirmed, e.time_confirmed, e.confirmed_what_option_id, e.what_multi_choice,
      e.poll_deadline, e.poll_status, e.guests_can_add_options
    FROM public.event_invite_links l
    JOIN public.events e ON e.id = l.event_id
    WHERE l.token = _token
    LIMIT 1
  ),
  me AS (
    SELECT g.id, g.name, g.status, g.voted_at FROM public.event_link_guests g, plan
    WHERE _guest_key IS NOT NULL AND g.guest_key = _guest_key AND g.event_id = plan.id
  ),
  counts AS (
    SELECT c.kind, c.option_id, c.votes FROM plan, public.poll_option_votes(plan.id) c
  ),
  mine AS (
    SELECT v.kind, v.option_id FROM public.event_link_guest_votes v JOIN me ON me.id = v.guest_id
  )
  SELECT jsonb_build_object(
    'closed', public.plan_polls_closed(plan.id),
    'deadline', plan.poll_deadline,
    'whatMulti', plan.what_multi_choice,
    'status', plan.poll_status,
    'guestsCanAdd', plan.guests_can_add_options,
    'voted', (SELECT count(*) FROM public.event_poll_voters v WHERE v.event_id = plan.id
        AND (v.user_id = plan.created_by OR EXISTS (SELECT 1 FROM public.event_participants p
          WHERE p.event_id = plan.id AND p.user_id = v.user_id AND p.status <> 'declined')))
      + (SELECT count(*) FROM public.event_link_guests g WHERE g.event_id = plan.id AND g.voted_at IS NOT NULL AND g.status <> 'declined'),
    'me', (SELECT jsonb_build_object('name', me.name, 'status', me.status, 'voted', me.voted_at IS NOT NULL) FROM me),
    'dates', CASE WHEN plan.date_confirmed THEN '[]'::jsonb ELSE COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', o.id, 'date', o.proposed_date, 'endDate', o.end_date,
        'startTime', to_char(o.start_time, 'HH24:MI'), 'endTime', to_char(o.end_time, 'HH24:MI'),
        'yes', COALESCE((SELECT c.votes FROM counts c WHERE c.kind = 'date' AND c.option_id = o.id), 0),
        'mine', EXISTS (SELECT 1 FROM mine m WHERE m.kind = 'date' AND m.option_id = o.id),
        'addedByMe', EXISTS (SELECT 1 FROM me WHERE me.id = o.suggested_by_guest)
      ) ORDER BY o.proposed_date, o.id)
      FROM public.event_date_options o WHERE o.event_id = plan.id), '[]'::jsonb) END,
    'times', CASE WHEN plan.time_confirmed THEN '[]'::jsonb ELSE COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', o.id, 'startTime', to_char(o.start_time, 'HH24:MI'), 'endTime', to_char(o.end_time, 'HH24:MI'),
        'yes', COALESCE((SELECT c.votes FROM counts c WHERE c.kind = 'time' AND c.option_id = o.id), 0),
        'mine', EXISTS (SELECT 1 FROM mine m WHERE m.kind = 'time' AND m.option_id = o.id),
        'addedByMe', EXISTS (SELECT 1 FROM me WHERE me.id = o.suggested_by_guest)
      ) ORDER BY o.start_time, o.id)
      FROM public.event_time_options o WHERE o.event_id = plan.id), '[]'::jsonb) END,
    'ideas', CASE WHEN plan.confirmed_what_option_id IS NOT NULL THEN '[]'::jsonb ELSE COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', o.id, 'title', o.title,
        'yes', COALESCE((SELECT c.votes FROM counts c WHERE c.kind = 'what' AND c.option_id = o.id), 0),
        'mine', EXISTS (SELECT 1 FROM mine m WHERE m.kind = 'what' AND m.option_id = o.id),
        'addedByMe', EXISTS (SELECT 1 FROM me WHERE me.id = o.suggested_by_guest)
      ) ORDER BY o.created_at, o.id)
      FROM public.event_what_options o
      WHERE o.event_id = plan.id
        AND NOT EXISTS (SELECT 1 FROM public.moderation_hidden h WHERE h.content_type = 'what_option' AND h.content_id = o.id)
      ), '[]'::jsonb) END
  )
  FROM plan
$$;

-- Reminders. Plans with an open poll: the day before and the morning voting closes, following the organiser's
-- two switches, only to people who haven't voted and haven't declined. Plans without a poll status: as before.
CREATE OR REPLACE FUNCTION public.due_reminders(_now timestamp with time zone DEFAULT now())
 RETURNS TABLE(user_id uuid, event_id uuid, type text, dedupe_key text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  WITH clock AS (
    SELECT p.user_id, (_now AT TIME ZONE p.notification_timezone) AS local_now
    FROM public.profiles p
  ),
  going AS (
    SELECT e.created_by AS user_id, e.id, e.date, e.end_date, e.time
    FROM public.events e
    WHERE e.date_confirmed AND e.date IS NOT NULL AND e.creator_rsvp IS DISTINCT FROM 'declined'
    UNION
    SELECT ep.user_id, e.id, e.date, e.end_date, e.time
    FROM public.events e
    JOIN public.event_participants ep ON ep.event_id = e.id
    WHERE e.date_confirmed AND e.date IS NOT NULL AND ep.status = 'confirmed'
  ),
  waiting AS (
    SELECT ep.user_id, e.id, e.poll_deadline, e.poll_remind_day_before, e.poll_remind_closing_day
    FROM public.events e
    JOIN public.event_participants ep ON ep.event_id = e.id
    WHERE e.poll_status = 'open' AND e.poll_deadline IS NOT NULL
      AND ep.status <> 'declined'
      AND NOT EXISTS (SELECT 1 FROM public.event_poll_voters v WHERE v.event_id = e.id AND v.user_id = ep.user_id)
  )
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
  -- Plans without a poll status: the day voting closes, from 8:00, while anything is still open.
  SELECT c.user_id, e.id, 'poll_closing'::text, 'poll_closing:' || e.id || ':' || c.user_id || ':' || e.poll_deadline
  FROM clock c
  JOIN public.event_participants ep ON ep.user_id = c.user_id
  JOIN public.events e ON e.id = ep.event_id
  WHERE e.poll_status IS NULL
    AND ep.status IN ('confirmed', 'pending', 'suggested', 'maybe')
    AND (
      NOT e.date_confirmed
      OR NOT e.time_confirmed
      OR (e.confirmed_what_option_id IS NULL
          AND EXISTS (SELECT 1 FROM public.event_what_options o WHERE o.event_id = e.id))
    )
    AND e.poll_deadline = c.local_now::date
    AND extract(hour FROM c.local_now) >= 8
  UNION ALL
  -- Open poll, the morning voting closes.
  SELECT c.user_id, w.id, 'poll_closing'::text, 'poll_closing:' || w.id || ':' || c.user_id || ':' || w.poll_deadline
  FROM clock c
  JOIN waiting w ON w.user_id = c.user_id
  WHERE w.poll_remind_closing_day
    AND w.poll_deadline = c.local_now::date
    AND extract(hour FROM c.local_now) >= 8
  UNION ALL
  -- Open poll, the day before voting closes.
  SELECT c.user_id, w.id, 'poll_closing_tomorrow'::text, 'poll_closing_eve:' || w.id || ':' || c.user_id || ':' || w.poll_deadline
  FROM clock c
  JOIN waiting w ON w.user_id = c.user_id
  WHERE w.poll_remind_day_before
    AND w.poll_deadline = c.local_now::date + 1
    AND extract(hour FROM c.local_now) >= 8
  UNION ALL
  -- Two days before a plan: guests who still have not answered. Not while the group is still voting.
  SELECT c.user_id, e.id, 'reply_reminder'::text, 'reply_reminder:' || e.id || ':' || c.user_id || ':' || e.date
  FROM clock c
  JOIN public.event_participants ep ON ep.user_id = c.user_id
  JOIN public.events e ON e.id = ep.event_id
  WHERE ep.status NOT IN ('confirmed', 'declined')
    AND e.poll_status IS DISTINCT FROM 'open'
    AND e.date_confirmed AND e.date IS NOT NULL
    AND e.created_by <> c.user_id
    AND ep.created_at <= _now - interval '3 hours'
    AND c.local_now >= (e.date + COALESCE(e.time, time '09:00')) - interval '48 hours'
    AND c.local_now <  (e.date + COALESCE(e.time, time '09:00')) - interval '45 hours'
$function$;

-- A plan's link is for its organisers; guests no longer read it.
DROP POLICY "Event members can view invite links" ON public.event_invite_links;
CREATE POLICY "Organisers can view invite links" ON public.event_invite_links FOR SELECT TO authenticated
  USING (public.is_event_admin(event_id, (select auth.uid())));
