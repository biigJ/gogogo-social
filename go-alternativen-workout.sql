-- go-alternativen-workout.sql — Alternativen als echtes Workout (Sätze, Wdh., Gewicht loggen). Angewendet (2026-12-01).
-- blocks im Format von course_sessions.blocks; Übungen nur aus dem Katalog (neue: Liegestütz an der Wand, Aufstehen vom Stuhl, Rudern mit Handtuch, Kniebeuge mit Sprung).
alter table go_alternatives add column if not exists blocks jsonb;

insert into go_exercise_catalog (name_key, name, labels, aliases, muscles, block_types, equipment) values
  ('liegestütz an der wand', 'Liegestütz an der Wand', '{Push,Oberkörper}', '{Wand-Liegestütz}', '{Brust,Trizeps,Schultern}', '{grund}', '{Körpergewicht}'),
  ('aufstehen vom stuhl', 'Aufstehen vom Stuhl', '{Beine}', '{"Sit to Stand"}', '{Beine,Glutes}', '{grund}', '{Körpergewicht}'),
  ('rudern mit handtuch', 'Rudern mit Handtuch', '{Pull,Oberkörper}', '{"Türrahmen-Rudern"}', '{"Oberer Rücken",Latissimus,Bizeps}', '{grund}', '{Körpergewicht}'),
  ('kniebeuge mit sprung', 'Kniebeuge mit Sprung', '{Beine,Sprung}', '{"Sprung-Kniebeugen","Squat Jumps"}', '{Beine,Glutes,Waden}', '{hybrid}', '{Körpergewicht}')
on conflict (name_key) do nothing;

update go_alternatives a set blocks = v.b, updated_at = now()
  from (values
  ('m1-mobility', '[{"type": "mobility", "items": [{"name": "90/90 Hüftrotation", "time_s": 120}, {"name": "Thorax-Rotation", "time_s": 120}, {"name": "Tiefer Hocksitz", "time_s": 120}]}]'::jsonb),
  ('m2-mobility', '[{"type": "mobility", "items": [{"name": "Hängen", "sets": 3, "time_s": 30}, {"name": "Tiefer Hocksitz", "sets": 3, "time_s": 60, "note": "mit leichtem Gewicht, wenn es sich gut anfühlt"}, {"name": "World''s Greatest Stretch", "sets": 2, "reps": 5}]}]'::jsonb),
  ('kg1-kniebeuge-wand', '[{"type": "grund", "items": [{"name": "Kniebeuge", "sets": 2, "reps": 10}, {"name": "Liegestütz an der Wand", "sets": 2, "reps": 10}]}, {"type": "mobility", "items": [{"name": "Tiefer Hocksitz", "time_s": 60}]}]'::jsonb),
  ('kg1-hocksitz-haengen', '[{"type": "mobility", "items": [{"name": "Tiefer Hocksitz", "sets": 3, "time_s": 30}, {"name": "Hängen", "sets": 3, "time_s": 20, "note": "oder Türrahmen-Dehnung"}, {"name": "Hüftbeuger-Dehnung kniend", "sets": 3, "time_s": 30, "note": "je Seite"}]}]'::jsonb),
  ('ku1-stuhl', '[{"type": "grund", "items": [{"name": "Aufstehen vom Stuhl", "sets": 3, "reps": 15, "note": "langsam runter, zügig hoch"}]}, {"type": "mobility", "items": [{"name": "Tiefer Hocksitz", "sets": 3, "time_s": 60}]}]'::jsonb),
  ('ku1-bruecke', '[{"type": "grund", "items": [{"name": "Glute Bridge", "sets": 3, "reps": 15}, {"name": "Wadenheben stehend", "sets": 3, "reps": 15}]}, {"type": "mobility", "items": [{"name": "90/90 Hüftrotation", "time_s": 60}]}]'::jsonb),
  ('ko1-wand', '[{"type": "grund", "items": [{"name": "Liegestütz an der Wand", "sets": 3, "reps": 12}, {"name": "Rudern mit Handtuch", "sets": 3, "reps": 12}]}, {"type": "mobility", "items": [{"name": "Hängen", "time_s": 30, "note": "oder Brustdehnung"}]}]'::jsonb),
  ('z1-mini', '[{"type": "hybrid", "items": [{"name": "Kniebeuge", "sets": 3, "reps": 10}, {"name": "Liegestütz an der Wand", "sets": 3, "reps": 10}, {"name": "Gehen", "sets": 3, "time_s": 120}]}]'::jsonb),
  ('kg2-50-50', '[{"type": "grund", "items": [{"name": "Liegestütz", "sets": 5, "reps": 10, "note": "Knie-Liegestütz zählen"}, {"name": "Kniebeuge", "sets": 5, "reps": 10}]}]'::jsonb),
  ('kg2-kb-komplex', '[{"type": "mobility", "items": [{"name": "Tiefer Hocksitz", "time_s": 60}]}, {"type": "hybrid", "items": [{"name": "Kettlebell Swing", "sets": 4, "reps": 15}, {"name": "Goblet Squat", "sets": 4, "reps": 10}, {"name": "Rudern einarmig", "sets": 4, "reps": 10}]}]'::jsonb),
  ('ku2-ausfall', '[{"type": "grund", "items": [{"name": "Walking Lunges", "sets": 4, "reps": 10, "note": "Rucksack als Gewicht erlaubt"}, {"name": "Kniebeuge", "sets": 4, "reps": 10}]}]'::jsonb),
  ('ku2-einbein', '[{"type": "grund", "items": [{"name": "Einbeiniges Kreuzheben", "sets": 3, "reps": 8, "note": "je Seite"}, {"name": "Bulgarische Kniebeuge", "sets": 3, "reps": 8, "note": "je Seite"}]}]'::jsonb),
  ('ko2-liegestuetz', '[{"type": "grund", "items": [{"name": "Liegestütz", "sets": 4, "reps": 10, "note": "Knie erlaubt"}]}, {"type": "mobility", "items": [{"name": "Unterarmstütz", "time_s": 60}]}]'::jsonb),
  ('ko2-band', '[{"type": "grund", "items": [{"name": "Rudern mit Band", "sets": 3, "reps": 15}, {"name": "Reverse Fly", "sets": 3, "reps": 15, "note": "Pull-Apart mit Band"}, {"name": "Schulterdrücken stehend", "sets": 3, "reps": 15, "note": "mit Band"}]}]'::jsonb),
  ('kg3-100-100', '[{"type": "hybrid", "items": [{"name": "Liegestütz", "sets": 10, "reps": 10}, {"name": "Kniebeuge", "sets": 10, "reps": 10}, {"name": "Walking Lunges", "sets": 5, "reps": 10}]}]'::jsonb),
  ('kg3-burpee-leiter', '[{"type": "hybrid", "items": [{"name": "Burpees", "sets": 10, "note": "Leiter 1 bis 10"}, {"name": "Kniebeuge", "sets": 10, "note": "Leiter 1 bis 10"}]}, {"type": "mobility", "items": [{"name": "Hängen", "time_s": 60}]}]'::jsonb),
  ('ku3-wallsit-sprung', '[{"type": "hybrid", "items": [{"name": "Wandsitz", "sets": 3, "time_s": 120}, {"name": "Kniebeuge mit Sprung", "sets": 3, "reps": 10, "note": "leise landen"}]}]'::jsonb),
  ('ko3-dips-push', '[{"type": "grund", "items": [{"name": "Liegestütz", "sets": 5, "reps": 10}, {"name": "Dips", "sets": 3, "reps": 10}]}, {"type": "mobility", "items": [{"name": "Hängen", "sets": 4, "time_s": 30}]}]'::jsonb)
  ) v(slug, b)
 where a.slug = v.slug;
