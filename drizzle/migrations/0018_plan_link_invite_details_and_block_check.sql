CREATE FUNCTION public.get_invite_details(_token uuid)
RETURNS TABLE(event_id uuid, title text, emoji text, event_date date, event_end_date date, event_time time without time zone, event_end_time time without time zone, location text, cover_image text, inviter_id uuid, inviter_username text, inviter_avatar text, inviter_display_name text, date_confirmed boolean, going_count integer)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT e.id, e.title, e.emoji, e.date, e.end_date, e.time, e.end_time, e.location, e.cover_image,
    e.created_by, p.username, p.avatar_url, p.display_name,
    e.date_confirmed,
    ((SELECT count(*) FROM public.event_participants ep
        WHERE ep.event_id = e.id AND ep.status = 'confirmed' AND ep.user_id <> e.created_by)
      + CASE WHEN e.creator_rsvp = 'confirmed' THEN 1 ELSE 0 END)::integer
  FROM public.event_invite_links l
  JOIN public.events e ON e.id = l.event_id
  LEFT JOIN public.profiles p ON p.user_id = e.created_by
  WHERE l.token = _token LIMIT 1;
$function$;

REVOKE ALL ON FUNCTION public.get_invite_details(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_invite_details(uuid) TO anon, authenticated, service_role;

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