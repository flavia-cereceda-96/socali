CREATE TABLE public.unavailable_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  day date NOT NULL,
  start_time time without time zone,
  end_time time without time zone,
  label text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT unavailable_blocks_times_together CHECK ((start_time IS NULL) = (end_time IS NULL)),
  CONSTRAINT unavailable_blocks_ends_after_start CHECK (start_time IS NULL OR end_time > start_time),
  CONSTRAINT unavailable_blocks_label_length CHECK (label IS NULL OR char_length(label) <= 60)
);

CREATE INDEX unavailable_blocks_user_day_idx ON public.unavailable_blocks (user_id, day);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.unavailable_blocks TO authenticated;
GRANT ALL ON public.unavailable_blocks TO service_role;

ALTER TABLE public.unavailable_blocks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners read their unavailable blocks" ON public.unavailable_blocks
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add their unavailable blocks" ON public.unavailable_blocks
  FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners change their unavailable blocks" ON public.unavailable_blocks
  FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners remove their unavailable blocks" ON public.unavailable_blocks
  FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

-- Busy days as before, plus days a friend marked unavailable as a whole.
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
    SELECT a.id, u.day, u.day
    FROM allowed a
    JOIN public.unavailable_blocks u ON u.user_id = a.id
    WHERE u.start_time IS NULL
      AND u.day BETWEEN _from AND _to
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

-- The hours each chosen friend is busy, per day. No hours means the whole day. Only when and never what.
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
    SELECT a.id, u.day, u.start_time, u.end_time
    FROM allowed a
    JOIN public.unavailable_blocks u ON u.user_id = a.id
    WHERE u.day BETWEEN _from AND _to
  )
  SELECT DISTINCT b.id, b.day, b.start_time, b.end_time
  FROM busy b
  WHERE b.day BETWEEN _from AND _to
  ORDER BY 1, 2, 3 NULLS FIRST
$function$;

REVOKE EXECUTE ON FUNCTION public.friend_busy_hours(uuid[], date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.friend_busy_hours(uuid[], date, date) TO authenticated, service_role;