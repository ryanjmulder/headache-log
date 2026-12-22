import { durationOf, isOngoing, medicationSummary, painLevelLabel } from './entry.js';
import { formatDate, formatDuration, formatTime, isSameDay, toDateInputValue } from './format.js';
import { PAIN_LEVELS } from './options.js';

const MINUTE_MS = 60_000;

const CSV_COLUMNS = [
  ['Start date', (entry) => toDateInputValue(new Date(entry.startedAt))],
  ['Start time', (entry) => formatTime(new Date(entry.startedAt))],
  ['End date', (entry) => (entry.endedAt ? toDateInputValue(new Date(entry.endedAt)) : '')],
  ['End time', (entry) => (entry.endedAt ? formatTime(new Date(entry.endedAt)) : '')],
  ['Duration (minutes)', (entry) => (entry.endedAt ? Math.round(durationOf(entry) / MINUTE_MS) : '')],
  ['Pain location', (entry) => entry.locations.join('; ')],
  ['Pain level', painLevelLabel],
  ['Took medication', (entry) => ({ true: 'Yes', false: 'No' })[entry.tookMedication] ?? ''],
  ['Medication', (entry) => entry.medications.join('; ')],
  ['Medication helped', (entry) => ({ yes: 'Yes', somewhat: 'A little', no: 'No' })[entry.medicationHelped] ?? ''],
  ['Cycle day', (entry) => entry.cycleDay ?? ''],
  ['Possible causes', (entry) => entry.causes.join('; ')],
  ['Other symptoms', (entry) => entry.symptoms.join('; ')],
  ['Notes', (entry) => entry.notes],
];

const oldestFirst = (first, second) => first.startedAt.localeCompare(second.startedAt);

export function entriesBetween(entries, fromDateValue, toDateValue) {
  const from = fromDateValue ? new Date(`${fromDateValue}T00:00`) : -Infinity;
  const to = toDateValue ? new Date(`${toDateValue}T23:59:59.999`) : Infinity;
  return entries
    .filter((entry) => new Date(entry.startedAt) >= from && new Date(entry.startedAt) <= to)
    .sort(oldestFirst);
}

function countsByLabel(entries, group) {
  const counts = new Map();
  entries.flatMap((entry) => entry[group]).forEach((label) => counts.set(label, (counts.get(label) ?? 0) + 1));
  return [...counts]
    .sort(([, firstCount], [, secondCount]) => secondCount - firstCount)
    .map(([label, count]) => `${label} (${count})`)
    .join(', ');
}

function countsByPainLevel(entries) {
  return Object.entries(PAIN_LEVELS)
    .map(([level, label]) => [label, entries.filter((entry) => entry.painLevel === level).length])
    .filter(([, count]) => count > 0)
    .map(([label, count]) => `${label} (${count})`)
    .join(', ');
}

function averageLength(entries) {
  const finished = entries.filter((entry) => !isOngoing(entry));
  if (finished.length === 0) return '';
  const total = finished.reduce((sum, entry) => sum + durationOf(entry), 0);
  return `${formatDuration(total / finished.length)} (from ${finished.length} finished)`;
}

function medicationResults(entries) {
  const countOf = (result) => entries.filter((entry) => entry.medicationHelped === result).length;
  if (!entries.some((entry) => entry.medicationHelped)) return '';
  return `helped ${countOf('yes')}, helped a little ${countOf('somewhat')}, did not help ${countOf('no')}`;
}

function withoutEmptyFacts(facts) {
  return facts.filter(([, value]) => value !== '' && value !== null);
}

function summaryFacts(entries) {
  const distinctDays = new Set(entries.map((entry) => toDateInputValue(new Date(entry.startedAt)))).size;
  const medicated = entries.filter((entry) => entry.tookMedication).length;
  const cycleDays = entries.map((entry) => entry.cycleDay).filter(Boolean).sort((first, second) => first - second);
  return withoutEmptyFacts([
    ['Headaches', `${entries.length} (on ${distinctDays} different ${distinctDays === 1 ? 'day' : 'days'})`],
    ['Average length', averageLength(entries)],
    ['Pain level', countsByPainLevel(entries)],
    ['Medication taken', `for ${medicated} of ${entries.length}`],
    ['Medication result', medicationResults(entries)],
    ['Pain location', countsByLabel(entries, 'locations')],
    ['Possible causes', countsByLabel(entries, 'causes')],
    ['Other symptoms', countsByLabel(entries, 'symptoms')],
    ['Cycle days', cycleDays.join(', ')],
  ]);
}

function endDescription(entry) {
  if (isOngoing(entry)) return 'Still going when this was prepared';
  const start = new Date(entry.startedAt);
  const end = new Date(entry.endedAt);
  const endTime = isSameDay(start, end) ? formatTime(end) : `${formatDate(end)}, ${formatTime(end)}`;
  return `${endTime} (lasted ${formatDuration(durationOf(entry))})`;
}

function entryFacts(entry) {
  return withoutEmptyFacts([
    ['Started', formatTime(new Date(entry.startedAt))],
    ['Ended', endDescription(entry)],
    ['Pain location', entry.locations.join(', ')],
    ['Pain level', painLevelLabel(entry)],
    ['Medication', medicationSummary(entry)],
    ['Cycle day', entry.cycleDay],
    ['Possible causes', entry.causes.join(', ')],
    ['Other symptoms', entry.symptoms.join(', ')],
    ['Notes', entry.notes],
  ]);
}

function periodDescription(entries, fromDateValue, toDateValue) {
  const from = fromDateValue ? new Date(`${fromDateValue}T00:00`) : new Date(entries[0].startedAt);
  const to = toDateValue ? new Date(`${toDateValue}T00:00`) : new Date();
  return `${formatDate(from)} to ${formatDate(to)}`;
}

export function buildReport(allEntries, fromDateValue, toDateValue) {
  const entries = entriesBetween(allEntries, fromDateValue, toDateValue);
  if (entries.length === 0) return null;
  return {
    title: 'Headache log',
    period: periodDescription(entries, fromDateValue, toDateValue),
    summary: summaryFacts(entries),
    headaches: entries.map((entry) => ({
      heading: formatDate(new Date(entry.startedAt)),
      facts: entryFacts(entry),
    })),
    entries,
  };
}

export function reportAsText(report) {
  const factLines = (facts, indent) => facts.map(([label, value]) => `${indent}${label}: ${value}`);
  return [
    report.title.toUpperCase(),
    report.period,
    '',
    'SUMMARY',
    ...factLines(report.summary, ''),
    '',
    'EACH HEADACHE',
    ...report.headaches.flatMap(({ heading, facts }, index) => [
      '',
      `${index + 1}. ${heading}`,
      ...factLines(facts, '   '),
    ]),
  ].join('\n');
}

function csvCell(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

export function reportAsCsv(report) {
  const header = CSV_COLUMNS.map(([name]) => csvCell(name)).join(',');
  const rows = report.entries.map((entry) => CSV_COLUMNS.map(([, valueOf]) => csvCell(valueOf(entry))).join(','));
  return [header, ...rows].join('\r\n');
}
