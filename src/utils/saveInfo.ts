export function saveShortNumber(value?: string) {
  return (value ?? '').trim().replace(/^(?:save|セーブ)\s*/i, '');
}

export function formatSaveInfo({ saveNumber, saveTiming }: {
  saveNumber?: string;
  saveTiming?: string;
}): string {
  return [saveNumber?.trim(), saveTiming?.trim()].filter(Boolean).join(' ・ ');
}

export function loadShortNumber(value?: string) {
  return (value ?? '').trim().replace(/^(?:load|ロード|save|セーブ)\s*/i, '');
}

export function formatLoadInfo({ loadNumber, loadTiming }: {
  loadNumber?: string;
  loadTiming?: string;
}): string {
  return [loadNumber?.trim(), loadTiming?.trim()].filter(Boolean).join(' ・ ');
}
