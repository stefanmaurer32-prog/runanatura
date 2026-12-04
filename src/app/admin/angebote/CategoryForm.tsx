'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { saveOfferCategory } from './category-actions';
import type { OfferCategory } from './offer-category';

type Props = {
  category: OfferCategory | null;
  nextOrder: number;
  onSaved: (saved: OfferCategory) => void;
  onClose: () => void;
  panelStyle: CSSProperties;
  fieldStyle: CSSProperties;
  buttonStyle: CSSProperties;
};

export default function CategoryForm({ category, nextOrder, onSaved, onClose, panelStyle, fieldStyle, buttonStyle }: Props) {
  const [name, setName] = useState(category?.name ?? '');
  const [description, setDescription] = useState(category?.description ?? '');
  const [icon, setIcon] = useState(category?.icon ?? '');
  const [order, setOrder] = useState(String(category?.sort_order ?? nextOrder));
  const [active, setActive] = useState(category?.active ?? true);
  const nameField = useRef<HTMLInputElement>(null);
  const [error, submit, pending] = useActionState(async (_previous: string, form: FormData) => {
    const result = await saveOfferCategory(category?.id ?? null, category?.updated_at ?? null, form);
    if ('error' in result) return result.error;
    onSaved(result.category);
    return '';
  }, '');

  useEffect(() => { nameField.current?.focus(); }, []);

  return (
    <form action={submit} aria-labelledby="category-form-heading" style={{ ...panelStyle, marginBottom: '20px' }}>
      <h3 id="category-form-heading" style={{ marginTop: 0 }}>{category ? 'Kategorie bearbeiten' : 'Kategorie hinzufügen'}</h3>
      {error && <p role="alert" style={{ color: '#A13B30' }}>{error}</p>}
      <fieldset disabled={pending} style={{ display: 'grid', gap: '12px', border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <label>
          Bezeichnung
          <input ref={nameField} style={fieldStyle} name="name" required maxLength={100} value={name} onChange={event => setName(event.target.value)} />
        </label>
        <label>
          Interne Beschreibung
          <textarea style={fieldStyle} name="description" rows={3} maxLength={2000} value={description} onChange={event => setDescription(event.target.value)} />
        </label>
        <label>
          Symbol (optional)
          <input style={fieldStyle} name="icon" placeholder="🌿" maxLength={16} value={icon} onChange={event => setIcon(event.target.value)} />
        </label>
        <label>
          Reihenfolge
          <input style={fieldStyle} name="sortOrder" type="number" min={0} max={99999} required value={order} onChange={event => setOrder(event.target.value)} />
        </label>
        <label>
          <input name="active" type="checkbox" checked={active} aria-describedby="offer-category-visibility" onChange={event => setActive(event.target.checked)} /> Kategorie aktiv
        </label>
        <small id="offer-category-visibility">Inaktive Kategorien und ihre Angebote werden auf der öffentlichen Angebotsseite ausgeblendet.</small>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          <button type="submit" style={buttonStyle}>{pending ? 'Wird gespeichert …' : 'Kategorie speichern'}</button>
          <button type="button" style={{ ...buttonStyle, background: 'transparent', color: '#536B32', border: '1px solid #536B32' }} onClick={onClose}>Abbrechen</button>
        </div>
      </fieldset>
    </form>
  );
}
