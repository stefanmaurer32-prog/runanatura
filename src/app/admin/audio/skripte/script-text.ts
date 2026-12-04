export const SCRIPT_TITLE_LIMIT = 140;
export const SCRIPT_BODY_LIMIT = 18000;
export const scriptMinutes = [3, 5, 8, 12, 18] as const;

export const themeLabels = {
  natur: 'Naturwahrnehmung',
  ankommen: 'Ankommen im Moment',
  abend: 'Abendruhe',
  freundlichkeit: 'Freundlichkeit mit sich selbst'
} as const;

export type ScriptTheme = keyof typeof themeLabels;

export type ScriptDraft = {
  title: string;
  theme: ScriptTheme;
  planned_minutes: number;
  body: string;
};

type ScriptLine = { type: 'heading' | 'speech'; text: string } | { type: 'pause'; seconds: number };

type Section = { heading: string; text: string };
type Template = { title: string; sections: Section[] };

const intro: Section = {
  heading: 'Ankommen',
  text: 'Wähle eine Haltung, in der du für einen Moment bleiben möchtest. Du kannst sitzen, liegen oder stehen. Lass den Blick ruhen oder schliesse die Augen, wenn das für dich angenehm ist. Nimm wahr, wo dein Körper Kontakt zur Unterlage hat. Gib dir einen Moment Zeit, hier anzukommen.'
};

const closing: Section = {
  heading: 'Abschluss',
  text: 'Nimm den Raum um dich wieder wahr. Vielleicht magst du deinen Blick heben oder Hände und Füsse bewegen. Wähle einen Eindruck, den du aus diesen Minuten mitnehmen möchtest. Lass dir Zeit für den Übergang zu dem, was als Nächstes kommt.'
};

const templates: Record<ScriptTheme, Template> = {
  natur: {
    title: 'Ein Moment mit der Natur',
    sections: [
      {
        heading: 'Einen Ort finden',
        text: 'Denke an einen Ort in der Natur, den du kennst oder an dem du gerade bist. Vielleicht ist es ein Baum am Wegrand, ein Blick aus dem Fenster oder ein Platz am Wasser. Richte die Aufmerksamkeit auf ein Detail. Es kann die Farbe eines Blatts sein oder die Linie, an der sich Licht und Schatten treffen.'
      },
      {
        heading: 'Nah und fern',
        text: 'Lass die Aufmerksamkeit von deinem Detail ein wenig weiterwandern. Was nimmst du direkt um dich herum wahr? Was ist weiter entfernt? Vielleicht hörst du ein Geräusch oder bemerkst eine Bewegung. Wechsle ein paar Mal zwischen nahen und fernen Eindrücken.'
      },
      {
        heading: 'Einen Eindruck vertiefen',
        text: 'Kehre zu dem Eindruck zurück, der dich gerade am meisten interessiert. Wenn sich etwas daran verändert, schau hin. Wenn er gleich bleibt, kannst du bei seiner Form, Farbe oder dem Klang verweilen. Du kannst dich auch einfach an den Raum um dich erinnern.'
      },
      {
        heading: 'Zeit zum Verweilen',
        text: 'Lass dir die nächsten Augenblicke Zeit, den Ort auf deine Art wahrzunehmen. Wenn deine Aufmerksamkeit weiterzieht, wähle wieder einen einzelnen Eindruck. Vielleicht bleibt am Ende ein Wort, das zu diesem Ort und zu diesem Moment passt.'
      }
    ]
  },
  ankommen: {
    title: 'Bei dir ankommen',
    sections: [
      {
        heading: 'Kontakt wahrnehmen',
        text: 'Lenke deine Aufmerksamkeit auf eine Stelle, die die Unterlage berührt. Vielleicht spürst du deine Füsse, den Sitz oder eine Hand auf deinem Bein. Bleib für einen Moment bei diesem Kontakt. Wie fühlt sich die Stelle gerade an?'
      },
      {
        heading: 'Dem Atem folgen',
        text: 'Wenn es für dich passt, nimm einen Atemzug wahr. Du kannst ihn an der Nase, an der Brust oder an der Bewegung deiner Kleidung bemerken. Lass den Atem in seinem eigenen Rhythmus fliessen.'
      },
      {
        heading: 'Zurückfinden',
        text: 'Vielleicht tauchen Gedanken auf. Wenn du das bemerkst, kannst du wieder zum Kontakt mit der Unterlage oder zum Atem zurückkehren. Wähle einen Punkt, der dir gerade leichtfällt, und bleibe für ein paar Augenblicke bei ihm.'
      },
      {
        heading: 'Ein ruhiger Moment',
        text: 'Widme die nächste stille Zeit diesem einen Punkt. Vielleicht ändert sich der Eindruck von Moment zu Moment. Lass dir so viel Raum, wie du brauchst, um diese kleinen Veränderungen wahrzunehmen.'
      }
    ]
  },
  abend: {
    title: 'Den Tag ausklingen lassen',
    sections: [
      {
        heading: 'Platz für den Abend',
        text: 'Nimm wahr, wie sich der Tag gerade in dir anfühlt. Vielleicht ist noch vieles lebendig. Wähle eine Stelle, an der du die Unterlage deutlich spürst. Lass dein Gewicht für einen Moment dorthin sinken.'
      },
      {
        heading: 'Einen Moment zurückblicken',
        text: 'Erinnere dich an eine kleine Begebenheit deines Tages. Es kann ein Gespräch, ein Licht vor dem Fenster oder der erste Schluck Tee gewesen sein. Lass nur die Erinnerung an diesen Moment auftauchen. Halte kurz inne und nimm wahr, welche Einzelheit dir geblieben ist.'
      },
      {
        heading: 'Zum Atem zurückkehren',
        text: 'Lass die Erinnerung weiterziehen. Kehre mit deiner Aufmerksamkeit zu einem Atemzug oder zum Kontakt mit der Unterlage zurück. Wenn weitere Bilder auftauchen, kannst du sie für den Moment vorbeiziehen lassen.'
      },
      {
        heading: 'Ein paar stille Minuten',
        text: 'Schenke dir diese stille Zeit. Vielleicht möchtest du die Haltung wechseln oder einfach hier verweilen. Wenn du einen Satz für den Abend suchst, probiere es mit: Für heute darf ich eine Pause machen.'
      }
    ]
  },
  freundlichkeit: {
    title: 'Ein freundlicher Moment für dich',
    sections: [
      {
        heading: 'Einen Platz für dich finden',
        text: 'Wähle einen Punkt, an dem du deine Hand oder deine Füsse wahrnehmen kannst. Wenn es angenehm ist, kannst du eine Hand auf deinen Arm legen. Nimm die Berührung wahr und gib dir Zeit, den Eindruck kennenzulernen.'
      },
      {
        heading: 'Passende Worte suchen',
        text: 'Stell dir vor, du würdest mit einer Person sprechen, die dir vertraut. Welche Worte würdest du ihr für diesen Moment anbieten? Wähle einen kurzen Satz, der sich auch für dich stimmig anhört. Vielleicht: Ich darf mir Zeit lassen.'
      },
      {
        heading: 'Dem Satz Raum geben',
        text: 'Wiederhole deinen Satz in Gedanken oder sprich ihn leise. Spüre einen Moment nach. Wenn andere Worte besser passen, kannst du den Satz ändern. Du kannst auch einfach wieder die Berührung oder den Boden unter deinen Füssen wahrnehmen.'
      },
      {
        heading: 'Worte für später',
        text: 'Nimm dir ein paar stille Augenblicke und entscheide, ob du deinen Satz mit in den Tag nehmen möchtest. Vielleicht gibt es später einen kleinen Moment, an dem du dich an ihn erinnern kannst.'
      }
    ]
  }
};

export function isScriptTheme(value: unknown): value is ScriptTheme {
  return typeof value === 'string' && Object.hasOwn(themeLabels, value);
}

export function parseScript(body: string): ScriptLine[] {
  const lines: ScriptLine[] = [];
  for (const raw of body.split(/\r?\n/)) {
    const text = raw.trim();
    if (!text) continue;
    const heading = /^##\s+(.+)$/.exec(text);
    const pause = /^\[pause\s+([1-9][0-9]{0,2})\s*(?:s|sekunden)\s*\]$/i.exec(text);
    if (heading) lines.push({ type: 'heading', text: heading[1] });
    else if (pause) lines.push({ type: 'pause', seconds: Number(pause[1]) });
    else lines.push({ type: 'speech', text });
  }
  return lines;
}

export function scriptTiming(body: string) {
  let words = 0;
  let pauseSeconds = 0;
  for (const line of parseScript(body)) {
    if (line.type === 'speech') words += line.text.split(/\s+/).length;
    if (line.type === 'pause') pauseSeconds += line.seconds;
  }
  const speakingSeconds = Math.ceil(words * 60 / 95);
  return { words, speakingSeconds, pauseSeconds, totalSeconds: speakingSeconds + pauseSeconds };
}

export function suggestScript(theme: ScriptTheme, duration: number) {
  const template = templates[theme];
  const passages = [intro, ...(duration === 3 ? template.sections.slice(0, 2) : template.sections), closing];
  const body = passages.map(section => `## ${section.heading}\n\n${section.text}`);
  const pauseCount = passages.length - 1;
  let silence = Math.max(0, duration * 60 - scriptTiming(body.join('\n\n')).speakingSeconds);
  const script = body.map((section, index) => {
    if (index === pauseCount) return section;
    const seconds = Math.round(silence / (pauseCount - index));
    silence -= seconds;
    return seconds > 0 ? `${section}\n\n[Pause ${seconds} s]` : section;
  });
  return { title: template.title, body: script.join('\n\n') };
}
