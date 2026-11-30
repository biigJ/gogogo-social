-- go-uebungen-screenshots.sql — Übungen aus Joschas Trainingsplan-Screenshots (2026-11-30). Angewendet.
-- Gleiche Übung unter anderem Namen → Alias am bestehenden Eintrag. Nur echt neue Übungen als neue Zeile. Idempotent.

-- 1) Aliase an bestehenden Übungen
with a(k, al) as (values
  ('kindhaltung mit strecken', array['Unterer Rücken Dehnen']),
  ('katze-kuh', array['Vierfüßler BWS Mobilisation']),
  ('thorax-rotation', array['Vierfüßler BWS Rotation']),
  ('world''s greatest stretch', array['World Greatest Stretch']),
  ('goblet squat', array['Kettlebell Frontkniebeuge']),
  ('frontkniebeuge', array['Dual Kettlebell Frontkniebeuge']),
  ('bulgarische kniebeuge', array['Kurzhantel Bulgarian Kniebeugen']),
  ('kniebeuge', array['Kniebeugen','Langhantel Kniebeugen']),
  ('rumänisches kreuzheben', array['Langhantel Kreuzheben gestreckt']),
  ('kreuzheben', array['Langhantel Kreuzheben']),
  ('hängen mit schulterblatt-heben', array['Schulterheben hängend']),
  ('langhantelrudern', array['Langhantel Rudern vorgebeugt']),
  ('rudern am kabel', array['Seilzug Rudern eng']),
  ('reverse fly', array['Seilzug Butterfly Reverse stehend']),
  ('bankdrücken langhantel', array['Langhantel Bankdrücken']),
  ('einbeiniges kreuzheben', array['Langhantel Kreuzheben einbeinig','Seilzug einbeiniges Kreuzheben gestreckt']),
  ('einbeiniges hüftheben', array['Beckenheben einbeinig']),
  ('hüftstrecken kniend plate loaded', array['Plate Loaded Hüftstrecken kniend']),
  ('hip thrust plate loaded', array['Hüftheben plate loaded (Hip Thrust)']),
  ('beinbeuger maschine', array['Maschine Beinbeuger']),
  ('beinstrecker maschine', array['Maschine Beinstrecker']),
  ('hüftabduktion 3d multi abductor', array['3D Multi Abductor']),
  ('klimmzug mit widerstandsband', array['Klimmzüge mit Widerstandsband']),
  ('latzug', array['Seilzug Latziehen zur Brust']),
  ('schulterdrücken stehend', array['Kettlebell Schulterdrücken einarmig','Langhantel Schulterdrücken stehend']),
  ('liegestütz auf knien', array['Liegestütze kniend']),
  ('schulterdrücken', array['Kurzhantel Schulterdrücken']),
  ('schulterdrücken kurzhantel sitzend', array['Kurzhantel Schulterdrücken sitzend']),
  ('schlitten schieben', array['Schlittenschieben']),
  ('rudergerät', array['Rudern Ergometer']),
  ('sandbag lunges', array['Core Bag Ausfallschritt vorwärts']),
  ('wall balls', array['Wallballs']),
  ('bizepscurl', array['SZ Bizeps Curls']),
  ('trizepsdrücken', array['Seilzug Trizepsdrücken im Obergriff']),
  ('box jump', array['Kastensprünge frontal']),
  ('kettlebell swing', array['Kettlebell Swings','Kettlebell Swings einarmig']),
  ('farmer carry', array['Kettlebell Carry einarmig']),
  ('umgekehrte crunches', array['Reverse Crunches']),
  ('skierg', array['Ski Ergometer'])
)
update go_exercise_catalog c
   set aliases = (select array_agg(distinct x order by x) from unnest(coalesce(c.aliases, '{}') || a.al) x)
  from a where c.name_key = a.k;

-- 2) Neue Übungen (gab es noch nicht, auch nicht unter anderem Namen)
insert into go_exercise_catalog (name_key, name, labels, aliases, muscles, block_types, equipment) values
  ('lendenwirbelsäule mobilisation', 'Lendenwirbelsäule Mobilisation', '{Mobility}', '{Kobra}', '{"Unterer Rücken",Bauch}', '{mobility}', '{Körpergewicht}'),
  ('oberschenkelrückseite dehnen', 'Oberschenkelrückseite Dehnen', '{Mobility}', '{"Oberschenkelrückseite Dehnen einbeinig stehend","Oberschenkelrückseite Dehnen aus Hocke"}', '{Beine,"Unterer Rücken"}', '{mobility}', '{Körpergewicht}'),
  ('krieger 1', 'Krieger 1', '{Mobility}', '{"Krieger 1 Yoga"}', '{Hüftbeuger,Beine,Schultern}', '{mobility}', '{Körpergewicht}'),
  ('taube', 'Taube', '{Mobility}', '{"Taube Yoga"}', '{Glutes,Hüftbeuger}', '{mobility}', '{Körpergewicht}'),
  ('hüftscheibenwischer', 'Hüftscheibenwischer', '{Mobility}', '{}', '{Glutes,Adduktoren,Abduktoren}', '{mobility}', '{Körpergewicht}'),
  ('wandsitz', 'Wandsitz', '{Beine}', '{}', '{Beine}', '{grund}', '{Körpergewicht}'),
  ('rückenstrecken 45° bank', 'Rückenstrecken 45° Bank', '{Unterkörper,Glutes}', '{"45 Bank Rückenstrecken aufrollen mit Gewicht"}', '{"Unterer Rücken",Glutes,Beine}', '{}', '{Gym-Geräte}'),
  ('hackenschmidt kniebeuge', 'Hackenschmidt Kniebeuge', '{Beine,Unterkörper}', '{"Beinpresse Hackenschmidt plate loaded"}', '{Beine,Glutes}', '{}', '{Gym-Geräte}'),
  ('kreuzheben im split stand', 'Kreuzheben im Split Stand', '{Beine,Glutes,Pull}', '{"Kurzhantel Kreuzheben im Split-Stand"}', '{Beine,Glutes,"Unterer Rücken"}', '{}', '{}'),
  ('t-bar rudern', 'T-Bar Rudern', '{Pull,Oberkörper}', '{"T-Bar Rudern Gerät"}', '{"Oberer Rücken",Latissimus,Bizeps}', '{}', '{Gym-Geräte}'),
  ('brustpresse maschine', 'Brustpresse Maschine', '{Push,Oberkörper}', '{"Maschine Brustpresse","Bankdrücken liegend plate loaded"}', '{Brust,Schultern,Trizeps}', '{}', '{Gym-Geräte}'),
  ('butterfly seilzug', 'Butterfly Seilzug', '{Push,Oberkörper}', '{"Seilzug Butterfly nach unten"}', '{Brust,Schultern}', '{}', '{Gym-Geräte}'),
  ('kettlebell windmill', 'Kettlebell Windmill', '{Rumpf,Mobility}', '{"Kettlebell Windmill High"}', '{Schultern,Rumpf,Glutes}', '{}', '{Kettlebells}'),
  ('turkish get up', 'Turkish Get Up', '{Mehrgelenkig,Rumpf}', '{"Get Ups"}', '{Ganzkörper,Schultern,Rumpf}', '{skill}', '{Kettlebells}'),
  ('kettlebell halo', 'Kettlebell Halo', '{Mobility,Oberkörper}', '{"Halo kniend mit Kettlebell"}', '{Schultern,Rumpf}', '{mobility}', '{Kettlebells}'),
  ('überkopf kniebeuge', 'Überkopf Kniebeuge', '{Beine,Mehrgelenkig}', '{"Kettlebell Überkopf Kniebeuge einarmig"}', '{Beine,Glutes,Schultern,Rumpf}', '{skill}', '{Kettlebells}'),
  ('umsetzen und stoßen', 'Umsetzen und Stoßen', '{Mehrgelenkig}', '{"Kettlebell Umsetzen und Stoßen","Clean and Jerk"}', '{Ganzkörper,Beine,Schultern}', '{}', '{Kettlebells}'),
  ('burpees', 'Burpees', '{Ausdauer,Mehrgelenkig}', '{Burpee}', '{Ganzkörper,Herz-Kreislauf}', '{hybrid}', '{Körpergewicht}'),
  ('sprinten', 'Sprinten', '{Ausdauer}', '{Sprints}', '{Herz-Kreislauf,Beine}', '{ausdauer}', '{}'),
  ('crunches', 'Crunches', '{Rumpf}', '{"Bauch Crunches auf Ball","Seilzug Crunches kniend"}', '{Bauch}', '{}', '{}'),
  ('ab roller', 'Ab Roller', '{Rumpf}', '{"Ab Roller Crunches"}', '{Bauch,Rumpf}', '{}', '{}'),
  ('jefferson curl', 'Jefferson Curl', '{Mobility}', '{"Kettlebell Jefferson Curl"}', '{"Unterer Rücken",Beine}', '{mobility}', '{Kettlebells}'),
  ('landmine press', 'Landmine Press', '{Push,Oberkörper}', '{"Landmine Press einarmig"}', '{Schultern,Brust,Trizeps,Rumpf}', '{}', '{Gym-Geräte}'),
  ('wood chop', 'Wood Chop', '{Rumpf}', '{"Kurzhantel Wood Chop","Seilzug Rumpfrotation"}', '{Rumpf,Bauch,Schultern}', '{}', '{}'),
  ('beinheben', 'Beinheben', '{Rumpf}', '{"Beinheben schräg","Beinheben hängend"}', '{Bauch,Hüftbeuger}', '{}', '{Gym-Geräte}')
on conflict (name_key) do nothing;
