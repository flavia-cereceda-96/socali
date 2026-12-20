CREATE OR REPLACE FUNCTION public.friend_busy_days(_friend_ids uuid[], _from date, _to date)
RETURNS TABLE(user_id uuid, day date)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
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
  )
  SELECT DISTINCT b.id, d.day::date
  FROM busy b
  CROSS JOIN LATERAL generate_series(
    GREATEST(b.first_day, _from)::timestamp,
    LEAST(b.last_day, _to)::timestamp,
    interval '1 day'
  ) AS d(day)
  ORDER BY 1, 2
$$;

REVOKE ALL ON FUNCTION public.friend_busy_days(uuid[], date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.friend_busy_days(uuid[], date, date) TO authenticated, service_role;