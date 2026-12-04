import type { readCompassSummary } from '../../../../lib/compass-summary';
import styles from '../../members.module.css';

type Summary = NonNullable<ReturnType<typeof readCompassSummary>>;

export type SavedCompassResult = {
  id: string;
  slug: string;
  revision: number;
  createdAt: string;
  summary: Summary;
};

const date = new Intl.DateTimeFormat('de-CH', {
  dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Europe/Zurich'
});
const number = new Intl.NumberFormat('de-CH');
const change = new Intl.NumberFormat('de-CH', { signDisplay: 'exceptZero' });
const titleKey = (title: string) => title.normalize('NFC').toLocaleLowerCase('de-CH');

function scoresByTheme(themes: Summary['themes']) {
  const scores = new Map<string, { title: string; values: number[] }>();
  for (const theme of themes) {
    const key = titleKey(theme.title);
    const entry = scores.get(key);
    if (entry) entry.values.push(theme.score);
    else scores.set(key, { title: theme.title, values: [theme.score] });
  }
  return scores;
}

function ComparedResults({ earlier, later }: { earlier: SavedCompassResult; later: SavedCompassResult }) {
  const sameRevision = earlier.revision === later.revision;
  const previous = scoresByTheme(earlier.summary.themes);
  const current = scoresByTheme(later.summary.themes);
  const themes = [...new Set([...current.keys(), ...previous.keys()])];

  const earlierGoals = new Map(earlier.summary.goals.map(goal => [titleKey(goal), goal]));
  const laterGoals = new Map(later.summary.goals.map(goal => [titleKey(goal), goal]));
  const goalGroups = [
    { label: 'Neu gewählt', goals: [...laterGoals].filter(([key]) => !earlierGoals.has(key)) },
    { label: 'In beiden Auswertungen', goals: [...laterGoals].filter(([key]) => earlierGoals.has(key)) },
    { label: 'Nur in der älteren Auswertung', goals: [...earlierGoals].filter(([key]) => !laterGoals.has(key)) }
  ].filter(group => group.goals.length);

  return <div className={styles.comparisonResults}>
    <h3>{later.summary.title}</h3>
    <dl className={styles.comparisonDates}>
      <div><dt>Ältere Auswertung</dt><dd><time dateTime={earlier.createdAt}>{date.format(new Date(earlier.createdAt))}</time>
        {!sameRevision && <small>Fassung {earlier.revision}</small>}</dd></div>
      <div><dt>Neuere Auswertung</dt><dd><time dateTime={later.createdAt}>{date.format(new Date(later.createdAt))}</time>
        {!sameRevision && <small>Fassung {later.revision}</small>}</dd></div>
    </dl>
    {!sameRevision && <p className={styles.notice}>Zwischen diesen Auswertungen wurde eine neue Kompass-Fassung veröffentlicht. Die Fragen und Gewichtungen können sich unterscheiden. Du siehst die gespeicherten Punkte aus beiden Fassungen.</p>}
    {themes.length > 0 && <>
      <table className={styles.comparisonTable} aria-describedby="kompass-punkte-hinweis">
        <caption>Punkte je Schwerpunkt</caption>
        <thead><tr><th scope="col">Schwerpunkt</th><th scope="col">Älter</th><th scope="col">Neuer</th>
          {sameRevision && <th scope="col">Änderung</th>}
        </tr></thead>
        <tbody>{themes.map(key => {
          const before = previous.get(key);
          const after = current.get(key);
          const difference = before?.values.length === 1 && after?.values.length === 1
            ? after.values[0] - before.values[0] : null;
          return <tr key={key}>
            <th scope="row">{after?.title ?? before?.title}</th>
            <td>{before?.values.map(score => number.format(score)).join(', ') ?? '–'}</td>
            <td>{after?.values.map(score => number.format(score)).join(', ') ?? '–'}</td>
            {sameRevision && <td>{difference === null ? '–' : change.format(difference)}</td>}
          </tr>;
        })}</tbody>
      </table>
      <p id="kompass-punkte-hinweis" className={styles.comparisonHint}>Die Punkte spiegeln deine Antworten zum jeweiligen Zeitpunkt wider. Ein Strich steht für einen fehlenden gespeicherten Wert oder eine nicht eindeutig berechenbare Änderung.</p>
    </>}
    <h4>Deine gewählten Ziele</h4>
    {goalGroups.length ? <div className={styles.comparisonGoals}>
      {goalGroups.map(group => <section key={group.label}>
        <h5>{group.label}</h5>
        <ul>{group.goals.map(([key, goal]) => <li key={key}>{goal}</li>)}</ul>
      </section>)}
    </div> : <p>In diesen Auswertungen hast du keine persönlichen Ziele ausgewählt.</p>}
  </div>;
}

export function CompassComparison({ results, firstId, secondId }: {
  results: SavedCompassResult[];
  firstId?: string;
  secondId?: string;
}) {
  const groups = new Map<string, SavedCompassResult[]>();
  for (const result of results) {
    const group = groups.get(result.slug);
    if (group) group.push(result);
    else groups.set(result.slug, [result]);
  }
  const available = [...groups.values()].filter(group => group.length >= 2);
  const requested = firstId !== undefined || secondId !== undefined;
  if (!results.length && !requested) return null;

  const first = results.find(result => result.id === firstId);
  const second = results.find(result => result.id === secondId);
  const error = !requested ? null
    : !first || !second ? 'Mindestens eine der gewählten Auswertungen ist nicht verfügbar.'
    : first.id === second.id ? 'Wähle zwei verschiedene Auswertungen.'
    : first.slug !== second.slug ? 'Wähle zwei Auswertungen aus demselben Kompass.' : null;
  const [latest, previous] = available[0] ?? [];
  const selectableId = (selected: SavedCompassResult | undefined, fallback: SavedCompassResult | undefined) =>
    selected && (groups.get(selected.slug)?.length ?? 0) > 1 ? selected.id : fallback?.id;
  const fields = [
    { name: 'erste', label: 'Erste Auswertung', id: selectableId(first, previous) },
    { name: 'zweite', label: 'Zweite Auswertung', id: selectableId(second, latest) }
  ];
  return <section className={styles.view} id="auswertungen-vergleichen" aria-labelledby="kompass-vergleich-titel">
    <h2 id="kompass-vergleich-titel">Auswertungen vergleichen</h2>
    {available.length > 0 ? <form action="#auswertungen-vergleichen" method="get" className={styles.comparisonForm}>
      {fields.map(field =>
        <label key={field.name}>{field.label}
          <select name={field.name} defaultValue={field.id} required>
            {available.map(group => <optgroup key={group[0].slug} label={group[0].summary.title}>
              {group.map(result => <option key={result.id} value={result.id}>{date.format(new Date(result.createdAt))}</option>)}
            </optgroup>)}
          </select>
        </label>
      )}
      <button type="submit" className={styles.primary}>Vergleichen</button>
    </form> : <p>Sobald du zwei Auswertungen desselben Kompasses gespeichert hast, kannst du sie hier vergleichen.</p>}
    {error && <p className={styles.notice} role="alert">{error}</p>}
    {first && second && !error && (Date.parse(first.createdAt) <= Date.parse(second.createdAt)
      ? <ComparedResults earlier={first} later={second}/>
      : <ComparedResults earlier={second} later={first}/>)}
  </section>;
}
