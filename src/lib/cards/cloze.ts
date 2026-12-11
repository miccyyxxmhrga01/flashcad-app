export type ClozeSegment =
  | { kind: "text"; value: string }
  | { kind: "cloze"; index: number; answer: string; hint?: string };

const CLOZE_REGEX = /\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/g;

export function parseClozeSegments(input: string): ClozeSegment[] {
  const segments: ClozeSegment[] = [];
  let lastIndex = 0;
  CLOZE_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = CLOZE_REGEX.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: "text", value: input.slice(lastIndex, match.index) });
    }
    segments.push({
      kind: "cloze",
      index: Number.parseInt(match[1], 10) || 1,
      answer: match[2],
      hint: match[3]?.trim() || undefined,
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < input.length) {
    segments.push({ kind: "text", value: input.slice(lastIndex) });
  }

  return segments;
}

export function hasClozeSyntax(input: string): boolean {
  CLOZE_REGEX.lastIndex = 0;
  return CLOZE_REGEX.test(input);
}

export function stripClozeAnswers(input: string): string {
  return input.replace(CLOZE_REGEX, (_, _idx, answer: string) => answer);
}

export function maskClozeForFront(input: string): string {
  return input.replace(
    CLOZE_REGEX,
    (_, _idx, _answer: string, hint?: string) =>
      hint ? `[${hint}]` : "[ ... ]"
  );
}

export function toAnkiClozeText(input: string): string {
  // Already uses Anki {{c1::answer}} or {{c1::answer::hint}} syntax.
  if (hasClozeSyntax(input)) return input;
  return `{{c1::${input}}}`;
}
