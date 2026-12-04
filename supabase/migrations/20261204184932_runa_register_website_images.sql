-- These public files already ship with Runa Natura. Register their existing URLs.
insert into public.cms_media (file_name,file_path,file_url,file_type,file_size,title,alt_text,folder)
select image.name,'/images/'||image.name,'/images/'||image.name,image.mime,image.bytes,image.title,image.alt,'cms-media'
from (values
  ('logo.png','image/png',184674,'Runa Natura Logo','Runa Natura – Zurück zu dir.'),
  ('background.webp','image/webp',121804,'Website-Hintergrund',''),
  ('branch.png','image/png',153829,'Botanischer Zweig',''),
  ('atelier.png','image/png',350082,'Naturatelier','Naturatelier von Runa Natura'),
  ('atelier-room.png','image/png',666256,'Raum des Naturateliers','Raum des Naturateliers'),
  ('weg.png','image/png',384231,'Wegbegleitung','Wegbegleitung von Runa Natura'),
  ('kreis.png','image/png',383246,'Seelenschwestern-Kreis','Seelenschwestern-Kreis von Runa Natura'),
  ('circle-room.png','image/png',541001,'Raum des Seelenschwestern-Kreises','Raum des Seelenschwestern-Kreises'),
  ('bluten.png','image/png',45990,'Blütenzauber','Blütenzauber Workshop'),
  ('wald.png','image/png',49848,'Waldzauber','Waldzauber Workshop'),
  ('kraft.png','image/png',50078,'Naturkraft','Naturkraft Workshop'),
  ('flower.png','image/png',305316,'Wegbegleiter','Blütenmotiv zur Wegbegleitung'),
  ('gift.png','image/png',71498,'Newsletter-Geschenk','Geschenk zur Newsletter-Anmeldung'),
  ('method.png','image/png',345401,'Methode der Wegbegleitung','Methode der Wegbegleitung'),
  ('room.png','image/png',183893,'Begleitungsraum','Raum für die Wegbegleitung'),
  ('symbol.png','image/png',86006,'Symbol des Seelenschwestern-Kreises','Symbol des Seelenschwestern-Kreises')
) as image(name,mime,bytes,title,alt)
where not exists (
  select 1 from public.cms_media m where m.folder='cms-media' and m.file_url='/images/'||image.name
);

-- Keep the catalogue entries for bundled public files when deleting uploaded media.
create policy cms_media_keep_website_originals on public.cms_media
  as restrictive for delete to authenticated
  using (not (
    folder is not distinct from 'cms-media' and file_path like '/images/%'
    and file_path is not distinct from file_url
  ));
