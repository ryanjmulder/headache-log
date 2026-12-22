import { PAIN_LEVELS } from './options.js';

const HELPED_WORDING = {
  yes: 'helped',
  somewhat: 'helped a little',
  no: 'did not help',
};

export function newEntry(now = new Date()) {
  return {
    id: crypto.randomUUID(),
    startedAt: now.toISOString(),
    endedAt: null,
    locations: [],
    painLevel: null,
    tookMedication: null,
    medications: [],
    medicationHelped: null,
    cycleDay: null,
    causes: [],
    symptoms: [],
    notes: '',
  };
}

export function painLevelLabel(entry) {
  return PAIN_LEVELS[entry.painLevel] ?? '';
}

export function isOngoing(entry) {
  return !entry.endedAt;
}

export function durationOf(entry, now = new Date()) {
  const end = entry.endedAt ? new Date(entry.endedAt) : now;
  return end - new Date(entry.startedAt);
}

export function medicationSummary(entry) {
  if (entry.tookMedication === null) return '';
  if (!entry.tookMedication) return 'None taken';
  const names = entry.medications.join(', ') || 'Yes (name not recorded)';
  const result = HELPED_WORDING[entry.medicationHelped];
  return result ? `${names}: ${result}` : names;
}
