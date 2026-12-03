export type CompassTopic = 'ruhe' | 'klarheit' | 'wachstum' | 'natur';

type CompassQuestion = {
  title: string;
  choices: Record<CompassTopic, string>;
};

export const questions: CompassQuestion[] = [
  {
    title: 'Wie fühlst du dich momentan?',
    choices: {
      ruhe: 'Ich sehne mich nach etwas mehr Ruhe.',
      klarheit: 'Ich suche Orientierung.',
      wachstum: 'Ich möchte mich weiterentwickeln.',
      natur: 'Ich möchte mich mehr mit der Natur verbinden.'
    }
  },
  {
    title: 'Was fehlt dir gerade am meisten?',
    choices: {
      ruhe: 'Zeit für mich.',
      klarheit: 'Klarheit bei Entscheidungen.',
      wachstum: 'Neue Erfahrungen.',
      natur: 'Zeit draussen.'
    }
  },
  {
    title: 'Was würde dir besonders guttun?',
    choices: {
      ruhe: 'Ein Moment für Entspannung und Achtsamkeit.',
      klarheit: 'Ein persönliches Gespräch.',
      wachstum: 'Austausch mit anderen.',
      natur: 'Ein Erlebnis in der Natur.'
    }
  },
  {
    title: 'Was möchtest du verändern?',
    choices: {
      ruhe: 'Ich möchte weniger Stress im Alltag.',
      klarheit: 'Ich möchte meinen eigenen Weg besser erkennen.',
      wachstum: 'Ich möchte mehr Vertrauen in mich selbst entwickeln.',
      natur: 'Ich möchte bewusster und naturverbundener leben.'
    }
  },
  {
    title: 'Was spricht dich spontan an?',
    choices: {
      ruhe: 'Meditation und Stille.',
      klarheit: 'Coaching und Reflexion.',
      wachstum: 'Gemeinsames Lernen.',
      natur: 'Wald, Wiesen und Berge.'
    }
  },
  {
    title: 'Was wünschst du dir für die nächste Zeit?',
    choices: {
      ruhe: 'Mehr innere Balance.',
      klarheit: 'Eine klare Richtung.',
      wachstum: 'Persönliches Wachstum.',
      natur: 'Mehr Naturverbundenheit.'
    }
  }
];

export const results = {
  ruhe: {
    title: 'Dein Weg führt zur inneren Ruhe',
    description: 'Du wünschst dir Raum zum Durchatmen und Ankommen. Ein kurzer Moment für dich kann ein Anfang sein.',
    prompt: 'Lass deine Schultern sinken und nimm drei Atemzüge wahr. Spüre, wie sich deine Füsse am Boden anfühlen.',
    href: '/mitglieder/audiothek',
    link: 'Meditationen in der Audiothek entdecken'
  },
  klarheit: {
    title: 'Dein Weg führt zu mehr Klarheit',
    description: 'Du möchtest besser erkennen, was dir wichtig ist und wohin dein nächster Schritt führen könnte.',
    prompt: 'Frag dich, welchen kleinen Schritt du dir heute zutraust. Schreib deine Antwort auf.',
    href: '/wegbegleitung',
    link: 'Persönliche Wegbegleitung kennenlernen'
  },
  wachstum: {
    title: 'Dein Weg führt zum Wachstum',
    description: 'Du hast Lust, Neues auszuprobieren und dich mit anderen auszutauschen. Dafür darfst du dir Zeit lassen.',
    prompt: 'Denk an etwas, das dich neugierig macht. Welche kleine Gelegenheit zum Ausprobieren kannst du dir diese Woche schaffen?',
    href: '/seelenschwestern-kreis',
    link: 'Den Seelenschwestern-Kreis kennenlernen'
  },
  natur: {
    title: 'Dein Weg führt zurück zur Natur',
    description: 'Zeit draussen kann dir helfen, im Alltag wieder bewusster wahrzunehmen, was dich umgibt.',
    prompt: 'Bleib auf deinem nächsten Weg kurz stehen. Welches Geräusch, welche Farbe und welche Bewegung fallen dir auf?',
    href: '/naturatelier',
    link: 'Naturatelier und Workshops entdecken'
  }
} satisfies Record<CompassTopic, { title: string; description: string; prompt: string; href: string; link: string }>;

export const topics = Object.keys(results) as CompassTopic[];

export function compassResults(answers: ReadonlyArray<CompassTopic | undefined>) {
  const scores = { ruhe: 0, klarheit: 0, wachstum: 0, natur: 0 };
  for (const answer of answers) {
    if (answer) scores[answer] += 1;
  }
  const highest = Math.max(...Object.values(scores));
  return topics.filter(topic => highest > 0 && scores[topic] === highest);
}
