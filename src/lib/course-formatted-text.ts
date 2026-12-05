type TextLine = { kind: 'paragraph' | 'bullet' | 'number'; lines: string[] };

export function courseTextGroups(text: string): TextLine[] {
  const groups: TextLine[] = [];
  let current: TextLine | undefined;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) {
      current = undefined;
      continue;
    }
    const bullet = /^\s*[-•]\s+(.+)$/.exec(line);
    const number = /^\s*\d+\.\s+(.+)$/.exec(line);
    const kind = bullet ? 'bullet' : number ? 'number' : 'paragraph';
    const value = bullet?.[1] ?? number?.[1] ?? line;
    if (!current || current.kind !== kind) {
      current = { kind, lines: [] };
      groups.push(current);
    }
    current.lines.push(value);
  }
  return groups;
}

export function courseInlineText(text: string) {
  const parts: { kind: 'text' | 'strong' | 'emphasis'; text: string }[] = [];
  let offset = 0;
  for (const match of text.matchAll(/\*\*([^*\r\n]+)\*\*|(?<![\p{L}\p{N}_])_([^_\r\n]+)_(?![\p{L}\p{N}_])/gu)) {
    const start = match.index;
    if (start > offset) parts.push({ kind: 'text', text: text.slice(offset, start) });
    parts.push(match[1] ? { kind: 'strong', text: match[1] } : { kind: 'emphasis', text: match[2] });
    offset = start + match[0].length;
  }
  if (offset < text.length) parts.push({ kind: 'text', text: text.slice(offset) });
  return parts;
}

export function plainCourseFormattedText(text: string) {
  return courseTextGroups(text).map(group => group.lines.map((line, index) => {
    const prefix = group.kind === 'bullet' ? '• ' : group.kind === 'number' ? `${index + 1}. ` : '';
    return prefix + courseInlineText(line).map(part => part.text).join('');
  }).join('\n')).join('\n\n');
}
