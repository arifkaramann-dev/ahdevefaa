-- Vakitlere Diyanet'in temkin payı eklenir: öğle +5, ikindi +4, akşam +7 dakika.
-- Aynı paylar src/lib/prayer-times.ts içinde de var.
create or replace function private.prayer_utc(_lat double precision, _lon double precision, _day date)
returns table(slot text, at timestamptz)
language plpgsql immutable set search_path = '' as $$
declare
  d double precision := (_day - date '2000-01-01') - _lon / 360;
  g double precision := 357.529 + 0.98560028 * d;
  q double precision := 280.459 + 0.98564736 * d;
  l double precision;
  e double precision := 23.439 - 0.00000036 * d;
  ra double precision;
  decl double precision;
  eqt double precision;
  noon double precision;
  asr_alt double precision;
  base timestamptz := (_day::timestamp at time zone 'UTC');
begin
  l := q + 1.915 * sind(g) + 0.02 * sind(2 * g);
  ra := atan2d(cosd(e) * sind(l), cosd(l)) / 15;
  ra := ra - 24 * floor(ra / 24);
  decl := asind(sind(e) * sind(l));
  eqt := q / 15 - ra + 12;
  eqt := eqt - 24 * floor(eqt / 24) - 12;
  noon := 12 - _lon / 15 - eqt;
  asr_alt := atand(1 / (1 + tand(abs(_lat - decl))));
  return query select s.slot, base + make_interval(mins => round(s.hours * 60)::int) from (values
    ('Sabah', noon - acosd(greatest(-1, least(1, (-sind(18) - sind(decl) * sind(_lat)) / (cosd(decl) * cosd(_lat))))) / 15),
    ('Öğle', noon + 5 / 60.0),
    ('İkindi', noon + acosd(greatest(-1, least(1, (sind(asr_alt) - sind(_lat) * sind(decl)) / (cosd(_lat) * cosd(decl))))) / 15 + 4 / 60.0),
    ('Akşam', noon + acosd(greatest(-1, least(1, (-sind(0.833) - sind(decl) * sind(_lat)) / (cosd(decl) * cosd(_lat))))) / 15 + 7 / 60.0),
    ('Yatsı', noon + acosd(greatest(-1, least(1, (-sind(17) - sind(decl) * sind(_lat)) / (cosd(decl) * cosd(_lat))))) / 15)
  ) as s(slot, hours);
end;
$$;
revoke all on function private.prayer_utc(double precision, double precision, date) from public, anon, authenticated;
