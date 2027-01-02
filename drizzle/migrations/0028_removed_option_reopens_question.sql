CREATE OR REPLACE FUNCTION public.remove_poll_option(_kind text, _option_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  -- Someone whose only choice under this question was the removed option has not said "none of these": the
  -- question is open for them again.
  UPDATE public.event_link_guests g
    SET answered = array_remove(COALESCE(g.answered, ARRAY['date', 'time', 'what']), _kind)
    WHERE g.event_id = _event_id
      AND EXISTS (SELECT 1 FROM public.event_link_guest_votes v WHERE v.guest_id = g.id AND v.kind = _kind AND v.option_id = _option_id)
      AND NOT EXISTS (SELECT 1 FROM public.event_link_guest_votes v WHERE v.guest_id = g.id AND v.kind = _kind AND v.option_id <> _option_id);
  IF _kind = 'date' THEN
    UPDATE public.event_poll_voters pv
      SET answered = array_remove(COALESCE(pv.answered, ARRAY['date', 'time', 'what']), _kind)
      WHERE pv.event_id = _event_id
        AND EXISTS (SELECT 1 FROM public.event_date_votes v WHERE v.date_option_id = _option_id AND v.user_id = pv.user_id AND v.vote = 'yes')
        AND NOT EXISTS (SELECT 1 FROM public.event_date_votes v JOIN public.event_date_options o ON o.id = v.date_option_id
                        WHERE o.event_id = _event_id AND o.id <> _option_id AND v.user_id = pv.user_id AND v.vote = 'yes');
  ELSIF _kind = 'time' THEN
    UPDATE public.event_poll_voters pv
      SET answered = array_remove(COALESCE(pv.answered, ARRAY['date', 'time', 'what']), _kind)
      WHERE pv.event_id = _event_id
        AND EXISTS (SELECT 1 FROM public.event_time_votes v WHERE v.time_option_id = _option_id AND v.user_id = pv.user_id AND v.vote = 'yes')
        AND NOT EXISTS (SELECT 1 FROM public.event_time_votes v JOIN public.event_time_options o ON o.id = v.time_option_id
                        WHERE o.event_id = _event_id AND o.id <> _option_id AND v.user_id = pv.user_id AND v.vote = 'yes');
  ELSE
    UPDATE public.event_poll_voters pv
      SET answered = array_remove(COALESCE(pv.answered, ARRAY['date', 'time', 'what']), _kind)
      WHERE pv.event_id = _event_id
        AND EXISTS (SELECT 1 FROM public.event_what_votes v WHERE v.what_option_id = _option_id AND v.user_id = pv.user_id AND v.vote = 'yes')
        AND NOT EXISTS (SELECT 1 FROM public.event_what_votes v JOIN public.event_what_options o ON o.id = v.what_option_id
                        WHERE o.event_id = _event_id AND o.id <> _option_id AND v.user_id = pv.user_id AND v.vote = 'yes');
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
$function$;