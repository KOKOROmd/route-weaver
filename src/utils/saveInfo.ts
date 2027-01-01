export function saveShortNumber(value?: string) {
  return (value ?? '').trim().replace(/^(?:save|セーブ)\s*/i, '');
}

export function formatSaveInfo({ saveNumber, saveTiming }: {
  saveNumber?: string;
  saveTiming?: string;
}): string {
  return [saveNumber?.trim(), saveTiming?.trim()].filter(Boolean).join(' ・ ');
}
