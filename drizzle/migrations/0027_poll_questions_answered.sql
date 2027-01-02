ALTER TABLE public.event_poll_voters ADD COLUMN answered text[];
ALTER TABLE public.event_link_guests ADD COLUMN answered text[];
COMMENT ON COLUMN public.event_poll_voters.answered IS 'Questions (date, time, what) the person answered, "None of these" included. NULL = every question (votes from before this was kept).';
COMMENT ON COLUMN public.event_link_guests.answered IS 'Questions (date, time, what) the visitor answered, "None of these" included. NULL = every question.';

-- Votes sent before: a question with picks was answered; one without stays open when the person picked elsewhere.
UPDATE public.event_poll_voters v SET answered = p.picked
FROM (
  SELECT v2.event_id, v2.user_id, ARRAY(SELECT t.k FROM (VALUES
      ('date', EXISTS (SELECT 1 FROM public.event_date_votes x JOIN public.event_date_options o ON o.id = x.date_option_id
                       WHERE o.event_id = v2.event_id AND x.user_id = v2.user_id AND x.vote = 'yes')),
      ('time', EXISTS (SELECT 1 FROM public.event_time_votes x JOIN public.event_time_options o ON o.id = x.time_option_id
                       WHERE o.event_id = v2.event_id AND x.user_id = v2.user_id AND x.vote = 'yes')),
      ('what', EXISTS (SELECT 1 FROM public.event_what_votes x JOIN public.event_what_options o ON o.id = x.what_option_id
                       WHERE o.event_id = v2.event_id AND x.user_id = v2.user_id AND x.vote = 'yes'))
    ) AS t(k, has) WHERE t.has) AS picked
  FROM public.event_poll_voters v2
) p
WHERE p.event_id = v.event_id AND p.user_id = v.user_id AND cardinality(p.picked) > 0;

UPDATE public.event_link_guests g SET answered = p.picked
FROM (
  SELECT g2.id, ARRAY(SELECT DISTINCT x.kind FROM public.event_link_guest_votes x WHERE x.guest_id = g2.id) AS picked
  FROM public.event_link_guests g2 WHERE g2.voted_at IS NOT NULL
) p
WHERE p.id = g.id AND cardinality(p.picked) > 0;

-- The questions an open vote asks.
CREATE FUNCTION public.poll_questions(_event_id uuid) RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT array_remove(ARRAY[
    CASE WHEN NOT e.date_confirmed AND EXISTS (SELECT 1 FROM public.event_date_options o WHERE o.event_id = e.id) THEN 'date' END,
    CASE WHEN NOT e.time_confirmed AND EXISTS (SELECT 1 FROM public.event_time_options o WHERE o.event_id = e.id) THEN 'time' END,
    CASE WHEN e.confirmed_what_option_id IS NULL
      AND (e.poll_asks_what OR EXISTS (SELECT 1 FROM public.event_what_options o WHERE o.event_id = e.id)) THEN 'what' END
  ], NULL)
  FROM public.events e WHERE e.id = _event_id
$$;
REVOKE ALL ON FUNCTION public.poll_questions(uuid) FROM PUBLIC, anon, authenticated;

-- Per counted voter: the questions still open for them, and the ones they answered with "None of these".
CREATE FUNCTION public.poll_voter_states(_event_id uuid)
RETURNS TABLE(user_id uuid, guest_id uuid, missing text[], nopick text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH ev AS (
    SELECT e.id, e.created_by, COALESCE(public.poll_questions(e.id), '{}'::text[]) AS qs FROM public.events e WHERE e.id = _event_id
  ),
  who AS (
    SELECT v.user_id, NULL::uuid AS guest_id, v.answered,
      ARRAY(SELECT t.k FROM (VALUES
        ('date', EXISTS (SELECT 1 FROM public.event_date_votes x JOIN public.event_date_options o ON o.id = x.date_option_id
                         WHERE o.event_id = ev.id AND x.user_id = v.user_id AND x.vote = 'yes')),
        ('time', EXISTS (SELECT 1 FROM public.event_time_votes x JOIN public.event_time_options o ON o.id = x.time_option_id
                         WHERE o.event_id = ev.id AND x.user_id = v.user_id AND x.vote = 'yes')),
        ('what', EXISTS (SELECT 1 FROM public.event_what_votes x JOIN public.event_what_options o ON o.id = x.what_option_id
                         WHERE o.event_id = ev.id AND x.user_id = v.user_id AND x.vote = 'yes'))
      ) AS t(k, has) WHERE t.has) AS picked
    FROM public.event_poll_voters v JOIN ev ON ev.id = v.event_id
    WHERE v.user_id = ev.created_by OR EXISTS (
      SELECT 1 FROM public.event_participants p WHERE p.event_id = ev.id AND p.user_id = v.user_id AND p.status <> 'declined')
    UNION ALL
    SELECT NULL::uuid, g.id, g.answered,
      ARRAY(SELECT DISTINCT x.kind FROM public.event_link_guest_votes x WHERE x.guest_id = g.id)
    FROM public.event_link_guests g JOIN ev ON ev.id = g.event_id
    WHERE g.voted_at IS NOT NULL AND g.status <> 'declined'
  )
  SELECT who.user_id, who.guest_id,
    ARRAY(SELECT q FROM unnest(ev.qs) q WHERE who.answered IS NOT NULL AND NOT q = ANY (who.answered) AND NOT q = ANY (who.picked)),
    ARRAY(SELECT q FROM unnest(ev.qs) q WHERE (who.answered IS NULL OR q = ANY (who.answered)) AND NOT q = ANY (who.picked))
  FROM who, ev
$$;
REVOKE ALL ON FUNCTION public.poll_voter_states(uuid) FROM PUBLIC, anon, authenticated;

-- The caller's open questions on the polls they already voted in.
CREATE FUNCTION public.my_poll_missing(_event_ids uuid[])
RETURNS TABLE(event_id uuid, missing text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT v.event_id, ARRAY(SELECT q FROM unnest(COALESCE(public.poll_questions(v.event_id), '{}'::text[])) q WHERE NOT q = ANY (v.answered))
  FROM public.event_poll_voters v
  JOIN public.events e ON e.id = v.event_id
  WHERE v.user_id = auth.uid() AND v.event_id = ANY (_event_ids) AND v.answered IS NOT NULL AND e.poll_status = 'open'
$$;
REVOKE ALL ON FUNCTION public.my_poll_missing(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_poll_missing(uuid[]) TO authenticated, service_role;

-- Sending votes, with the questions the person answered. _answered NULL = an older app that doesn't say.
CREATE FUNCTION public.send_poll_answers(_event_id uuid, _date_ids uuid[] DEFAULT '{}'::uuid[], _time_ids uuid[] DEFAULT '{}'::uuid[], _what_ids uuid[] DEFAULT '{}'::uuid[], _answered text[] DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
  _me uuid := auth.uid();
  _event public.events%ROWTYPE;
  _first boolean;
  _kinds text[];
  _stored text[];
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

  _kinds := array_remove(ARRAY[
    CASE WHEN cardinality(COALESCE(_date_ids, '{}')) > 0 THEN 'date' END,
    CASE WHEN cardinality(COALESCE(_time_ids, '{}')) > 0 THEN 'time' END,
    CASE WHEN cardinality(COALESCE(_what_ids, '{}')) > 0 THEN 'what' END], NULL);
  -- An older app: no picks anywhere was "none of these" throughout; otherwise a question without picks is still open.
  _stored := CASE
    WHEN _answered IS NULL THEN CASE WHEN cardinality(_kinds) = 0 THEN NULL ELSE _kinds END
    ELSE ARRAY(SELECT k FROM unnest(ARRAY['date', 'time', 'what']) k WHERE k = ANY (_answered) OR k = ANY (_kinds))
  END;

  INSERT INTO public.event_poll_voters (event_id, user_id, answered) VALUES (_event_id, _me, _stored)
  ON CONFLICT (event_id, user_id) DO UPDATE SET voted_at = now(), answered = EXCLUDED.answered;
  -- Someone who said they can't make it and votes after all is back in, still to answer.
  UPDATE public.event_participants p SET status = 'pending'
    WHERE p.event_id = _event_id AND p.user_id = _me AND p.status = 'declined';
  RETURN _first;
END;
$function$;
REVOKE ALL ON FUNCTION public.send_poll_answers(uuid, uuid[], uuid[], uuid[], text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_poll_answers(uuid, uuid[], uuid[], uuid[], text[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.send_poll_votes(_event_id uuid, _date_ids uuid[] DEFAULT '{}'::uuid[], _time_ids uuid[] DEFAULT '{}'::uuid[], _what_ids uuid[] DEFAULT '{}'::uuid[])
RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$
  SELECT public.send_poll_answers(_event_id, _date_ids, _time_ids, _what_ids, NULL)
$$;

CREATE FUNCTION public.send_invite_poll_answers(_token uuid, _name text, _guest_key uuid DEFAULT NULL::uuid, _date_ids uuid[] DEFAULT '{}'::uuid[], _time_ids uuid[] DEFAULT '{}'::uuid[], _what_ids uuid[] DEFAULT '{}'::uuid[], _new_options jsonb DEFAULT '[]'::jsonb, _answered text[] DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
  _event public.events%ROWTYPE;
  _clean text := btrim(coalesce(_name, ''));
  _status text;
  _key uuid;
  _guest_id uuid;
  _new jsonb;
  _added uuid;
  _kinds text[];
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

  _kinds := ARRAY(SELECT DISTINCT v.kind FROM public.event_link_guest_votes v WHERE v.guest_id = _guest_id);
  UPDATE public.event_link_guests g SET answered = CASE
      WHEN _answered IS NULL THEN CASE WHEN cardinality(_kinds) = 0 THEN NULL ELSE _kinds END
      ELSE ARRAY(SELECT k FROM unnest(ARRAY['date', 'time', 'what']) k WHERE k = ANY (_answered) OR k = ANY (_kinds))
    END
    WHERE g.id = _guest_id;
  RETURN _key;
END;
$function$;
REVOKE ALL ON FUNCTION public.send_invite_poll_answers(uuid, text, uuid, uuid[], uuid[], uuid[], jsonb, text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.send_invite_poll_answers(uuid, text, uuid, uuid[], uuid[], uuid[], jsonb, text[]) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.send_invite_poll_votes(_token uuid, _name text, _guest_key uuid DEFAULT NULL::uuid, _date_ids uuid[] DEFAULT '{}'::uuid[], _time_ids uuid[] DEFAULT '{}'::uuid[], _what_ids uuid[] DEFAULT '{}'::uuid[], _new_options jsonb DEFAULT '[]'::jsonb)
RETURNS uuid
LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$
  SELECT public.send_invite_poll_answers(_token, _name, _guest_key, _date_ids, _time_ids, _what_ids, _new_options, NULL)
$$;

CREATE OR REPLACE FUNCTION public.plan_poll_progress(_event_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  states AS (
    SELECT s.user_id, s.guest_id, s.missing, s.nopick FROM ev, public.poll_voter_states(ev.id) s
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
      THEN COALESCE((SELECT jsonb_agg(ballots.b) FROM ballots), '[]'::jsonb) ELSE '[]'::jsonb END,
    -- Questions the caller still has to vote on, after having voted on others.
    'myMissing', COALESCE((SELECT to_jsonb(s.missing) FROM states s WHERE s.user_id = auth.uid()), '[]'::jsonb),
    -- How many voters still have a question open, and how many answered "None of these" per question.
    'partial', (SELECT count(*) FROM states s WHERE cardinality(s.missing) > 0),
    'none', jsonb_build_object(
      'date', (SELECT count(*) FROM states s WHERE 'date' = ANY (s.nopick)),
      'time', (SELECT count(*) FROM states s WHERE 'time' = ANY (s.nopick)),
      'what', (SELECT count(*) FROM states s WHERE 'what' = ANY (s.nopick))),
    -- Organisers only: who still has which question open.
    'partialVoters', CASE WHEN public.is_event_admin(ev.id, auth.uid()) THEN COALESCE((
        SELECT jsonb_agg(jsonb_build_object('userId', s.user_id, 'guestId', s.guest_id, 'missing', to_jsonb(s.missing)))
        FROM states s WHERE cardinality(s.missing) > 0), '[]'::jsonb) ELSE '[]'::jsonb END
  )
  FROM ev
$function$;

CREATE OR REPLACE FUNCTION public.get_invite_polls(_token uuid, _guest_key uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  ),
  states AS (
    SELECT s.guest_id, s.missing, s.nopick FROM plan, public.poll_voter_states(plan.id) s WHERE plan.poll_status = 'open'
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
    'partial', (SELECT count(*) FROM states s WHERE cardinality(s.missing) > 0),
    'none', jsonb_build_object(
      'date', (SELECT count(*) FROM states s WHERE 'date' = ANY (s.nopick)),
      'time', (SELECT count(*) FROM states s WHERE 'time' = ANY (s.nopick)),
      'what', (SELECT count(*) FROM states s WHERE 'what' = ANY (s.nopick))),
    'me', (SELECT jsonb_build_object('name', me.name, 'status', me.status, 'voted', me.voted_at IS NOT NULL,
        'missing', COALESCE((SELECT to_jsonb(s.missing) FROM states s WHERE s.guest_id = me.id), '[]'::jsonb)) FROM me),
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
$function$;