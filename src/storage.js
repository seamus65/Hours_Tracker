import { DEFAULT_TARGET } from './logic.js';

const KEY = 'hoursTracker.v1';
export const emptyData = () => ({ entries: {}, overrides: {}, target: DEFAULT_TARGET });

export function loadData() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? normalise(JSON.parse(raw)) : emptyData();
  } catch {
    return emptyData();
  }
}

export function saveData(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* storage full or blocked - ignore */
  }
}

export function normalise(obj) {
  if (!obj || typeof obj !== 'object' || typeof obj.entries !== 'object' || obj.entries === null) {
    throw new Error('This file is not a Hours Tracker export.');
  }
  return {
    entries: obj.entries,
    overrides: obj.overrides && typeof obj.overrides === 'object' ? obj.overrides : {},
    target: Number.isFinite(Number(obj.target)) ? Number(obj.target) : DEFAULT_TARGET,
  };
}

export function parseImport(text) {
  return normalise(JSON.parse(text));
}

export function downloadJSON(data, filename = 'hours-data.json') {
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
