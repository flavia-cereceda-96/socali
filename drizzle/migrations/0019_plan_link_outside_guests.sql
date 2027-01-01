CREATE TABLE public.event_link_guests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 40),
  status text NOT NULL CHECK (status IN ('confirmed', 'declined')),
  guest_key uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX event_link_guests_event_id_idx ON public.event_link_guests (event_id);
GRANT ALL ON public.event_link_guests TO service_role;
ALTER TABLE public.event_link_guests ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.event_link_guests IS 'People who answered a plan link without an account. Read and written only through the functions below, so the private guest_key never leaves the database.';

-- Someone without an account answers a plan link. Returns the private key their browser keeps to change the answer.
CREATE FUNCTION public.reply_to_invite_as_guest(_token uuid, _name text, _status text, _guest_key uuid DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  _event_id uuid;
  _clean text := btrim(coalesce(_name, ''));
  _key uuid;
BEGIN
  IF _status NOT IN ('confirmed', 'declined') THEN
    RAISE EXCEPTION 'Invalid status';
  END IF;
  IF char_length(_clean) < 1 OR char_length(_clean) > 40 THEN
    RAISE EXCEPTION 'Please add your name (up to 40 characters).';
  END IF;

  SELECT l.event_id INTO _event_id FROM public.event_invite_links l WHERE l.token = _token LIMIT 1;
  IF _event_id IS NULL THEN
    RAISE EXCEPTION 'This invite isn''t available.';
  END IF;

  IF _guest_key IS NOT NULL THEN
    UPDATE public.event_link_guests g
      SET name = _clean, status = _status, updated_at = now()
      WHERE g.guest_key = _guest_key AND g.event_id = _event_id
      RETURNING g.guest_key INTO _key;
    IF _key IS NOT NULL THEN
      RETURN _key;
    END IF;
  END IF;

  IF (SELECT count(*) FROM public.event_link_guests g WHERE g.event_id = _event_id) >= 100 THEN
    RAISE EXCEPTION 'This plan can''t take more answers through the link.';
  END IF;

  INSERT INTO public.event_link_guests (event_id, name, status)
  VALUES (_event_id, _clean, _status)
  RETURNING guest_key INTO _key;
  RETURN _key;
END;
$function$;
REVOKE ALL ON FUNCTION public.reply_to_invite_as_guest(uuid, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reply_to_invite_as_guest(uuid, text, text, uuid) TO anon, authenticated, service_role;

-- The outside guests of a plan, for the people on it. Never the private key.
CREATE FUNCTION public.plan_link_guests(_event_id uuid)
RETURNS TABLE(id uuid, name text, status text)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT g.id, g.name, g.status
  FROM public.event_link_guests g
  WHERE g.event_id = _event_id
    AND (public.is_event_creator(_event_id, auth.uid()) OR public.is_event_participant(_event_id, auth.uid()))
  ORDER BY g.created_at, g.id;
$function$;
REVOKE ALL ON FUNCTION public.plan_link_guests(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.plan_link_guests(uuid) TO authenticated, service_role;

-- The organiser or a co-organiser takes an outside guest off the plan. True when one was removed.
CREATE FUNCTION public.remove_plan_link_guest(_guest_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  _event_id uuid;
BEGIN
  SELECT g.event_id INTO _event_id FROM public.event_link_guests g WHERE g.id = _guest_id;
  IF _event_id IS NULL THEN
    RETURN false;
  END IF;
  IF NOT (public.is_event_creator(_event_id, auth.uid()) OR public.is_event_co_admin(_event_id, auth.uid())) THEN
    RAISE EXCEPTION 'Only the organisers can do this' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.event_link_guests g WHERE g.id = _guest_id;
  RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION public.remove_plan_link_guest(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.remove_plan_link_guest(uuid) TO authenticated, service_role;

-- The invite page's count now includes outside guests who said they're in. Still a number only.
CREATE OR REPLACE FUNCTION public.get_invite_details(_token uuid)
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
      + (SELECT count(*) FROM public.event_link_guests g
        WHERE g.event_id = e.id AND g.status = 'confirmed')
      + CASE WHEN e.creator_rsvp = 'confirmed' THEN 1 ELSE 0 END)::integer
  FROM public.event_invite_links l
  JOIN public.events e ON e.id = l.event_id
  LEFT JOIN public.profiles p ON p.user_id = e.created_by
  WHERE l.token = _token LIMIT 1;
$function$;