import Link from 'next/link';

export const privacyRequestMarkup = '[Datenschutzbegehren einreichen](/datenschutzbegehren)';

export function hasPrivacyRequestLink(content?: string | null) {
  return content?.split(/\r?\n/).some(line => line.trim() === privacyRequestMarkup) ?? false;
}

export function PrivacyRequestText({ content }: { content: string }) {
  return content.split(/(\r?\n)/).map((line, index) => line.trim() === privacyRequestMarkup
    ? <Link key={index} className="btn" href="/datenschutzbegehren">Datenschutzbegehren einreichen</Link>
    : line);
}

export default function PrivacyRequestEntry() {
  return (
    <section className="intro" aria-labelledby="privacy-request-heading">
      <h2 id="privacy-request-heading">Datenschutzbegehren</h2>
      <p>Du möchtest erfahren, welche Personendaten wir über dich bearbeiten, oder Daten korrigieren oder löschen lassen? Das Formular ist ohne Kundenkonto zugänglich.</p>
      <Link className="btn" href="/datenschutzbegehren">Datenschutzbegehren einreichen</Link>
    </section>
  );
}
