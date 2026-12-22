CREATE FUNCTION public.notify_calendar_share()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'pending' THEN
    INSERT INTO public.activity_feed (user_id, type, source_user_id)
    VALUES (NEW.recipient_id, 'calendar_request', NEW.requester_id);
  ELSIF TG_OP = 'UPDATE' AND NEW.status = 'accepted' AND OLD.status <> 'accepted' THEN
    INSERT INTO public.activity_feed (user_id, type, source_user_id)
    VALUES (NEW.requester_id, 'calendar_accepted', NEW.recipient_id);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.notify_calendar_share() FROM public, anon, authenticated;

CREATE TRIGGER calendar_share_announced
  AFTER INSERT OR UPDATE OF status ON public.calendar_shares
  FOR EACH ROW EXECUTE FUNCTION public.notify_calendar_share();