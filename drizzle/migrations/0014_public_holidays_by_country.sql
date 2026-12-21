ALTER TABLE public.profiles
  ADD COLUMN holiday_country text
  CONSTRAINT profiles_holiday_country_code CHECK (holiday_country IS NULL OR holiday_country ~ '^[A-Z]{2}$');

COMMENT ON COLUMN public.profiles.holiday_country IS 'Two-letter country whose public holidays the person sees on their calendar; NULL shows none.';

CREATE TABLE public.public_holidays (
  country_code text NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  day date NOT NULL,
  name text NOT NULL,
  local_name text NOT NULL,
  PRIMARY KEY (country_code, day, name)
);

CREATE TABLE public.public_holiday_years (
  country_code text NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  year integer NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  fetched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (country_code, year)
);

GRANT SELECT ON public.public_holidays, public.public_holiday_years TO authenticated;
GRANT ALL ON public.public_holidays, public.public_holiday_years TO service_role;

ALTER TABLE public.public_holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_holiday_years ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Signed-in people can read public holidays" ON public.public_holidays
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Signed-in people can read which holiday years are loaded" ON public.public_holiday_years
  FOR SELECT TO authenticated USING (true);