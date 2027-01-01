ALTER TABLE public.events
  ADD COLUMN time_confirmed boolean NOT NULL DEFAULT true,
  ADD COLUMN what_multi_choice boolean NOT NULL DEFAULT true;

ALTER TABLE public.event_date_options ADD COLUMN end_date date;

-- Time options and their votes.
CREATE TABLE public.event_time_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  start_time time NOT NULL,
  end_time time,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX event_time_options_event_id_idx ON public.event_time_options (event_id, start_time);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_time_options TO authenticated;
GRANT ALL ON public.event_time_options TO service_role;
ALTER TABLE public.event_time_options ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.event_time_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  time_option_id uuid NOT NULL REFERENCES public.event_time_options(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  vote text NOT NULL DEFAULT 'yes' CHECK (vote IN ('yes', 'no')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (time_option_id, user_id)
);
CREATE INDEX event_time_votes_user_id_idx ON public.event_time_votes (user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_time_votes TO authenticated;
GRANT ALL ON public.event_time_votes TO service_role;
ALTER TABLE public.event_time_votes ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.event_id_for_time_option(_option_id uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT event_id FROM public.event_time_options WHERE id = _option_id $$;

CREATE POLICY "Members can view time options" ON public.event_time_options FOR SELECT TO authenticated
  USING (public.is_event_creator(event_id, (select auth.uid())) OR public.is_event_participant(event_id, (select auth.uid())));
CREATE POLICY "Admins can add time options" ON public.event_time_options FOR INSERT TO authenticated
  WITH CHECK (public.is_event_admin(event_id, (select auth.uid())));
CREATE POLICY "Admins can update time options" ON public.event_time_options FOR UPDATE TO authenticated
  USING (public.is_event_admin(event_id, (select auth.uid())))
  WITH CHECK (public.is_event_admin(event_id, (select auth.uid())));
CREATE POLICY "Admins can delete time options" ON public.event_time_options FOR DELETE TO authenticated
  USING (public.is_event_admin(event_id, (select auth.uid())));

CREATE POLICY "Members can view time votes" ON public.event_time_votes FOR SELECT TO authenticated
  USING (public.is_event_creator(public.event_id_for_time_option(time_option_id), (select auth.uid()))
      OR public.is_event_participant(public.event_id_for_time_option(time_option_id), (select auth.uid())));
CREATE POLICY "Members can cast their own time votes" ON public.event_time_votes FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id
    AND (public.is_event_creator(public.event_id_for_time_option(time_option_id), (select auth.uid()))
      OR public.is_event_participant(public.event_id_for_time_option(time_option_id), (select auth.uid()))));
CREATE POLICY "Members can update their own time votes" ON public.event_time_votes FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Members can delete their own time votes" ON public.event_time_votes FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- Votes from people who answered the plan's link by name. Reached only through the functions below.
CREATE TABLE public.event_link_guest_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guest_id uuid NOT NULL REFERENCES public.event_link_guests(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('date', 'time', 'what')),
  option_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (guest_id, kind, option_id)
);
CREATE INDEX event_link_guest_votes_option_idx ON public.event_link_guest_votes (option_id);
ALTER TABLE public.event_link_guest_votes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.event_link_guest_votes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.event_link_guest_votes TO service_role;

-- Voting closes once the deadline day has passed where the organiser lives.
CREATE FUNCTION public.plan_polls_closed(_event_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT COALESCE((
    SELECT e.poll_deadline IS NOT NULL
      AND (now() AT TIME ZONE COALESCE(p.notification_timezone, 'UTC'))::date > e.poll_deadline
    FROM public.events e
    LEFT JOIN public.profiles p ON p.user_id = e.created_by
    WHERE e.id = _event_id
  ), false)
$$;

CREATE FUNCTION public.refuse_votes_after_deadline()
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
  IF _event_id IS NOT NULL AND public.plan_polls_closed(_event_id) THEN
    RAISE EXCEPTION 'Voting has closed.';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER refuse_date_votes_after_deadline BEFORE INSERT OR UPDATE ON public.event_date_votes
  FOR EACH ROW EXECUTE FUNCTION public.refuse_votes_after_deadline();
CREATE TRIGGER refuse_time_votes_after_deadline BEFORE INSERT OR UPDATE ON public.event_time_votes
  FOR EACH ROW EXECUTE FUNCTION public.refuse_votes_after_deadline();
CREATE TRIGGER refuse_what_votes_after_deadline BEFORE INSERT OR UPDATE ON public.event_what_votes
  FOR EACH ROW EXECUTE FUNCTION public.refuse_votes_after_deadline();

-- "Pick one": a yes for one idea takes away the same person's yes for the plan's other ideas.
CREATE FUNCTION public.keep_single_what_choice()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  _event_id uuid;
BEGIN
  IF NEW.vote <> 'yes' THEN
    RETURN NEW;
  END IF;
  SELECT o.event_id INTO _event_id
  FROM public.event_what_options o
  JOIN public.events e ON e.id = o.event_id
  WHERE o.id = NEW.what_option_id AND NOT e.what_multi_choice;
  IF _event_id IS NOT NULL THEN
    DELETE FROM public.event_what_votes v
    USING public.event_what_options o
    WHERE v.what_option_id = o.id
      AND o.event_id = _event_id
      AND v.user_id = NEW.user_id
      AND v.what_option_id <> NEW.what_option_id
      AND v.vote = 'yes';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER keep_single_what_choice AFTER INSERT OR UPDATE ON public.event_what_votes
  FOR EACH ROW EXECUTE FUNCTION public.keep_single_what_choice();

-- How many link votes each option got: numbers only, for people on the plan.
CREATE FUNCTION public.plan_link_guest_votes(_event_id uuid)
RETURNS TABLE(kind text, option_id uuid, votes integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT v.kind, v.option_id, count(*)::integer
  FROM public.event_link_guest_votes v
  JOIN public.event_link_guests g ON g.id = v.guest_id
  WHERE g.event_id = _event_id
    AND g.status = 'confirmed'
    AND (public.is_event_creator(_event_id, auth.uid()) OR public.is_event_participant(_event_id, auth.uid()))
  GROUP BY v.kind, v.option_id
$$;
REVOKE ALL ON FUNCTION public.plan_link_guest_votes(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_link_guest_votes(uuid) TO authenticated, service_role;

-- What the invite page shows of a plan's open polls: options and counts, never who voted.
CREATE FUNCTION public.get_invite_polls(_token uuid, _guest_key uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH plan AS (
    SELECT e.id, e.date_confirmed, e.time_confirmed, e.confirmed_what_option_id, e.what_multi_choice, e.poll_deadline
    FROM public.event_invite_links l
    JOIN public.events e ON e.id = l.event_id
    WHERE l.token = _token
    LIMIT 1
  ),
  me AS (
    SELECT g.id FROM public.event_link_guests g, plan
    WHERE _guest_key IS NOT NULL AND g.guest_key = _guest_key AND g.event_id = plan.id
  ),
  link_votes AS (
    SELECT v.kind, v.option_id, count(*) AS votes
    FROM public.event_link_guest_votes v
    JOIN public.event_link_guests g ON g.id = v.guest_id
    JOIN plan ON plan.id = g.event_id
    WHERE g.status = 'confirmed'
    GROUP BY v.kind, v.option_id
  ),
  mine AS (
    SELECT v.kind, v.option_id FROM public.event_link_guest_votes v JOIN me ON me.id = v.guest_id
  )
  SELECT jsonb_build_object(
    'closed', public.plan_polls_closed(plan.id),
    'deadline', plan.poll_deadline,
    'whatMulti', plan.what_multi_choice,
    'dates', CASE WHEN plan.date_confirmed THEN '[]'::jsonb ELSE COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', o.id, 'date', o.proposed_date, 'endDate', o.end_date,
        'startTime', to_char(o.start_time, 'HH24:MI'), 'endTime', to_char(o.end_time, 'HH24:MI'),
        'yes', (SELECT count(*) FROM public.event_date_votes dv WHERE dv.date_option_id = o.id AND dv.vote = 'yes')
             + COALESCE((SELECT lv.votes FROM link_votes lv WHERE lv.kind = 'date' AND lv.option_id = o.id), 0),
        'mine', EXISTS (SELECT 1 FROM mine m WHERE m.kind = 'date' AND m.option_id = o.id)
      ) ORDER BY o.proposed_date, o.id)
      FROM public.event_date_options o WHERE o.event_id = plan.id), '[]'::jsonb) END,
    'times', CASE WHEN plan.time_confirmed THEN '[]'::jsonb ELSE COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', o.id, 'startTime', to_char(o.start_time, 'HH24:MI'), 'endTime', to_char(o.end_time, 'HH24:MI'),
        'yes', (SELECT count(*) FROM public.event_time_votes tv WHERE tv.time_option_id = o.id AND tv.vote = 'yes')
             + COALESCE((SELECT lv.votes FROM link_votes lv WHERE lv.kind = 'time' AND lv.option_id = o.id), 0),
        'mine', EXISTS (SELECT 1 FROM mine m WHERE m.kind = 'time' AND m.option_id = o.id)
      ) ORDER BY o.start_time, o.id)
      FROM public.event_time_options o WHERE o.event_id = plan.id), '[]'::jsonb) END,
    'ideas', CASE WHEN plan.confirmed_what_option_id IS NOT NULL THEN '[]'::jsonb ELSE COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', o.id, 'title', o.title,
        'yes', (SELECT count(*) FROM public.event_what_votes wv WHERE wv.what_option_id = o.id AND wv.vote = 'yes')
             + COALESCE((SELECT lv.votes FROM link_votes lv WHERE lv.kind = 'what' AND lv.option_id = o.id), 0),
        'mine', EXISTS (SELECT 1 FROM mine m WHERE m.kind = 'what' AND m.option_id = o.id)
      ) ORDER BY o.created_at, o.id)
      FROM public.event_what_options o
      WHERE o.event_id = plan.id
        AND NOT EXISTS (SELECT 1 FROM public.moderation_hidden h WHERE h.content_type = 'what_option' AND h.content_id = o.id)
      ), '[]'::jsonb) END
  )
  FROM plan
$$;
REVOKE ALL ON FUNCTION public.get_invite_polls(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_invite_polls(uuid, uuid) TO anon, authenticated, service_role;

-- A visitor's votes, saved with their name. They count as going; the same browser can change them until voting closes.
CREATE FUNCTION public.vote_on_invite_as_guest(
  _token uuid, _name text, _guest_key uuid DEFAULT NULL,
  _date_ids uuid[] DEFAULT '{}', _time_ids uuid[] DEFAULT '{}', _what_ids uuid[] DEFAULT '{}'
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  _event public.events%ROWTYPE;
  _key uuid;
  _guest_id uuid;
BEGIN
  SELECT e.* INTO _event
  FROM public.event_invite_links l JOIN public.events e ON e.id = l.event_id
  WHERE l.token = _token LIMIT 1;
  IF _event.id IS NULL THEN
    RAISE EXCEPTION 'This invite isn''t available.';
  END IF;
  IF public.plan_polls_closed(_event.id) THEN
    RAISE EXCEPTION 'Voting has closed.';
  END IF;

  _key := public.reply_to_invite_as_guest(_token, _name, 'confirmed', _guest_key);
  SELECT g.id INTO _guest_id FROM public.event_link_guests g WHERE g.guest_key = _key AND g.event_id = _event.id;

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
  RETURN _key;
END;
$$;
REVOKE ALL ON FUNCTION public.vote_on_invite_as_guest(uuid, text, uuid, uuid[], uuid[], uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vote_on_invite_as_guest(uuid, text, uuid, uuid[], uuid[], uuid[]) TO anon, authenticated, service_role;