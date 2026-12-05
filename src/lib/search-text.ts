const germanDigraphs: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue' };

function searchForms(text: string) {
  const lower = text.normalize('NFC').toLowerCase().replace(/ß/g, 'ss');
  const expanded = lower.replace(/[äöü]/g, character => germanDigraphs[character]);
  const stripAccents = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '');
  const folded = stripAccents(lower);
  const transliterated = stripAccents(expanded);
  return folded === transliterated ? [folded] : [folded, transliterated];
}

export function createTextSearch(query: string) {
  const terms = query.trim().split(/\s+/).filter(Boolean).map(searchForms);
  return (text: string) => {
    if (!terms.length) return true;
    const forms = searchForms(text);
    return terms.every(term => term.some(variant => forms.some(form => form.includes(variant))));
  };
}
