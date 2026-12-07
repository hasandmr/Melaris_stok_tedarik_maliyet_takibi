/** Özel ebat işareti — note öneki (quality_name kolonu canlıda olmayabilir). */
export const CUSTOM_SIZE_QUALITY = "Özel Ebat";
export const CUSTOM_SIZE_NOTE_PREFIX = "[Özel Ebat]";

export function isCustomSizeRow(row: {
  quality_name?: string | null;
  note?: string | null;
}): boolean {
  const note = (row.note ?? "").trim();
  if (note.startsWith(CUSTOM_SIZE_NOTE_PREFIX)) return true;
  const q = (row.quality_name ?? "").trim();
  return q === CUSTOM_SIZE_QUALITY;
}

export function withCustomSizeNote(note: string | null | undefined): string {
  const body = (note ?? "").trim();
  if (!body) return CUSTOM_SIZE_NOTE_PREFIX;
  if (body.startsWith(CUSTOM_SIZE_NOTE_PREFIX)) return body;
  return `${CUSTOM_SIZE_NOTE_PREFIX} ${body}`;
}

export function displayCustomSizeNote(note: string | null | undefined): string {
  const raw = (note ?? "").trim();
  if (!raw.startsWith(CUSTOM_SIZE_NOTE_PREFIX)) return raw;
  return raw.slice(CUSTOM_SIZE_NOTE_PREFIX.length).trim();
}
