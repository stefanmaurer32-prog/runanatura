-- Classify the existing Insight Timer entries only when no category has been chosen.
update public.runa_audio_entries entry
set category_id = category.id, revision = entry.revision + 1
from public.runa_audio_categories category
where entry.category_id is null
  and (entry.id, category.name) in (
    ('achtsamkeit-auf-schweizerdeutsch', 'Geführte Meditationen'),
    ('waldspaziergang-schweizerdeutsch', 'Naturmeditationen')
  );

-- An editable example remains in the admin editor until it is explicitly released.
insert into public.runa_course_drafts (slug, title, summary, body, curriculum)
values (
  'e540f465-adbc-4ca5-afe4-7280ecdaa28e',
  'Natur bewusst erleben',
  'Drei kurze Kapitel, um anzukommen, deine Sinne zu erkunden und einen eigenen Naturmoment in den Alltag mitzunehmen.',
  'Für diesen Kurs brauchst du einen Ort, an dem du einen Moment in Ruhe bleiben kannst. Das kann ein Garten, ein Balkon, ein Park oder der Blick aus deinem Fenster sein. Plane pro Lektion zwischen fünf und zehn Minuten ein.

Nach drei Kapiteln kannst du einen passenden Ort wählen, eine kleine Sinnesübung durchführen und eine persönliche Routine für deinen Alltag formulieren.',
  $outline$[
    {
      "id": "6c5ff771-3a7a-428b-9872-233c73df7cab",
      "title": "Einen Ort finden",
      "lessons": [
        {
          "id": "f38c1af9-187c-4c0b-922d-4ed77abc778d",
          "title": "Ankommen und beobachten",
          "minutes": 5,
          "text": "Wähle einen Platz, an dem du für ein paar Minuten bleiben magst. Du kannst sitzen, stehen oder dich langsam bewegen. Lass deinen Blick über die Umgebung gehen und entscheide, ob der Ort für die Übung passt. Die Aufgabe ist, etwas zu beobachten, das gerade da ist.",
          "exercise": "Wähle einen Gegenstand in deiner Nähe. Beschreibe erst seine Farbe, dann seine Form und dann ein Detail. Verwende dafür je einen Satz. Frag dich zum Schluss, welches Detail du bei deinem ersten Blick übersehen hast."
        }
      ]
    },
    {
      "id": "b1ad18c3-297e-4acf-8fb1-f89fbaf31b7e",
      "title": "Die Sinne erkunden",
      "lessons": [
        {
          "id": "aa92232d-d475-402a-bc89-4ee30ada9d57",
          "title": "Nahes und Fernes hören",
          "minutes": 8,
          "text": "Bleib am gleichen Ort oder suche dir einen anderen. Geräusche können nah, fern, gleichmässig oder kurz sein. Wechsle bewusst zwischen einem Geräusch in deiner Nähe und einem in der Ferne. Wenn du wenig hörst, kannst du stattdessen den Wechsel mit dem Blick üben.",
          "exercise": "Nimm dir eine Minute für einen nahen Eindruck, eine Minute für einen fernen Eindruck und eine Minute für beide zusammen. Notiere am Ende zwei Wörter für das, was den Ort auszeichnet."
        }
      ]
    },
    {
      "id": "d0c836c8-d9cd-48c6-8fc6-176609a08205",
      "title": "Den Moment mitnehmen",
      "lessons": [
        {
          "id": "ce2e9333-5fa9-4615-87fa-26d2d2ef3b7a",
          "title": "Eine kleine Routine wählen",
          "minutes": 7,
          "text": "Schau auf deine Notizen aus den ersten beiden Kapiteln. Entscheide, welche Beobachtung du gern wiederholen würdest. Wähle einen Anlass, der in deinem Alltag schon vorkommt, zum Beispiel den ersten Blick aus dem Fenster oder den Heimweg.",
          "exercise": "Vervollständige den Satz: Wenn ich morgen …, nehme ich mir zwei Minuten für …. Vereinbare mit dir selbst einen Ort und eine Zeit. Komm nach der Übung zu diesem Satz zurück und passe ihn an, wenn etwas anderes besser funktioniert hat."
        }
      ]
    }
  ]$outline$::jsonb
)
on conflict (slug) do nothing;
