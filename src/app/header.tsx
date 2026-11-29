'use client';

import { useState } from 'react';
import Link from 'next/link';

const links = [
  ['Start', '/'],
  ['Naturatelier', '/naturatelier'],
  ['Wegbegleitung', '/wegbegleitung'],
  ['Seelenschwestern-Kreis', '/seelenschwestern-kreis'],
  ['Über Runa Natura', '/ueber-runa-natura'],
  ['Kontakt', '/kontakt']
];

export default function Header() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <header>
        <button
          className="hamb"
          aria-label="Menü öffnen"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          ☰
        </button>

        <nav>
          {links.map(([n, u]) => (
            <Link key={u} href={u}>
              {n}
            </Link>
          ))}
        </nav>
      </header>

      <div className="brand">

        <img
          className="branch left"
          src="/images/branch.png"
          alt=""
        />

        <Link href="/">
          <img
            className="logo"
            src="/images/logo.png"
            alt="RUNA NATURA – Zurück zu dir."
          />
        </Link>

        <img
          className="branch right"
          src="/images/branch.png"
          alt=""
        />

      </div>

      {open && (
        <>
          <button
            className="shade"
            aria-label="Menü schliessen"
            onClick={() => setOpen(false)}
          />

          <aside>
            <button
              className="close"
              onClick={() => setOpen(false)}
              aria-label="Menü schliessen"
            >
              ×
            </button>

            <img
              src="/images/logo.png"
              alt="Runa Natura"
            />

            {links.map(([n, u]) => (
              <Link
                onClick={() => setOpen(false)}
                key={u}
                href={u}
              >
                {n}
              </Link>
            ))}

            <Link
              onClick={() => setOpen(false)}
              href="/newsletter"
            >
              Newsletter
            </Link>

          </aside>
        </>
      )}
    </>
  );
}
