import { elementFrom, goHome, markOnlyPressed, showToast } from '../dom.js';
import { backUpToDriveInBackground } from '../drive-backup.js';
import { newEntry } from '../entry.js';
import { cycleDayOn, escapeHtml, toDateTimeInputValue } from '../format.js';
import { PAIN_LEVELS } from '../options.js';
import { clearReminder, remindAboutOngoing } from '../reminders.js';
import * as store from '../store.js';

const LONGEST_PLAUSIBLE_CYCLE_DAYS = 60;
const MINUTE_MS = 60_000;

const QUICK_TIMES = [
  ['Just now', 0],
  ['30 min ago', 30],
  ['1 hour ago', 60],
  ['2 hours ago', 120],
];

const HELPED_CHOICES = [
  ['yes', 'Yes'],
  ['somewhat', 'A little'],
  ['no', 'No'],
];

const TIME_FIELDS = ['startedAt', 'endedAt'];

const EVERY_SECTION = ['location', 'painLevel', 'start', 'end', 'medication', 'cycle', 'causes', 'symptoms', 'notes'];

const MODES = {
  new: {
    title: 'New headache',
    sections: EVERY_SECTION.filter((section) => section !== 'end'),
    saveLabel: 'Save',
    savedMessage: 'Saved. Feel better soon.',
  },
  followUp: {
    title: 'Headache gone',
    sections: ['end', 'medication', 'notes'],
    saveLabel: 'Save',
    savedMessage: 'Saved. Glad it is over.',
  },
  edit: {
    title: 'Headache details',
    sections: EVERY_SECTION,
    saveLabel: 'Save changes',
    savedMessage: 'Changes saved.',
  },
};

const SECTIONS = {
  location: {
    render: (entry) => fieldset('Where is the pain?', optionChips('locations', entry.locations)),
    read: (form) => ({ locations: chosenOptions(form, 'locations') }),
  },
  painLevel: {
    render: (entry) =>
      fieldset('How bad is it?', singleChoiceChips('painLevel', Object.entries(PAIN_LEVELS), entry.painLevel)),
    read: (form) => ({ painLevel: new FormData(form).get('painLevel') }),
  },
  start: {
    render: (entry, mode) =>
      fieldset('When did it start?', timeField('startedAt', entry.startedAt, { isNow: mode === 'new' })),
    read: (form) => ({ startedAt: timeFrom(form, 'startedAt') }),
  },
  end: {
    render: (entry, mode) =>
      fieldset(
        'When did it go away?',
        timeField('endedAt', entry.endedAt, { isNow: mode === 'followUp' }) +
          (mode === 'edit' ? '<p class="hint">Leave this empty while the headache is still going.</p>' : ''),
      ),
    read: (form) => ({ endedAt: timeFrom(form, 'endedAt') }),
  },
  medication: {
    render: (entry, mode) => fieldset('Did you take anything for it?', medicationFields(entry, mode)),
    read: readMedication,
  },
  cycle: {
    render: (entry, mode) => fieldset('What day of your cycle is it?', cycleFields(entry, mode)),
    read: readCycleDay,
  },
  causes: {
    render: (entry) => fieldset('What might have caused it?', optionChips('causes', entry.causes)),
    read: (form) => ({ causes: chosenOptions(form, 'causes') }),
  },
  symptoms: {
    render: (entry) => fieldset('Any other symptoms?', optionChips('symptoms', entry.symptoms)),
    read: (form) => ({ symptoms: chosenOptions(form, 'symptoms') }),
  },
  notes: {
    render: (entry) =>
      fieldset(
        'Anything else?',
        `<textarea name="notes" rows="3" aria-label="Notes" placeholder="Optional notes">${escapeHtml(entry.notes)}</textarea>`,
      ),
    read: (form) => ({ notes: form.elements.notes.value.trim() }),
  },
};

function fieldset(legend, body) {
  return `<fieldset><legend>${legend}</legend>${body}</fieldset>`;
}

function chip(type, name, value, label, checked) {
  return `<label class="chip">
    <input type="${type}" name="${name}" value="${escapeHtml(value)}" ${checked ? 'checked' : ''}>
    <span>${escapeHtml(label)}</span>
  </label>`;
}

function optionChips(group, chosen) {
  const labels = [...new Set([...store.optionsFor(group), ...chosen])];
  return `<div class="chips" data-chips="${group}">
      ${labels.map((label) => chip('checkbox', group, label, label, chosen.includes(label))).join('')}
    </div>
    <div class="add-option">
      <input type="text" data-new-option="${group}" placeholder="Something else" aria-label="Something else" enterkeyhint="done">
      <button type="button" class="quiet" data-add-option="${group}">Add</button>
    </div>`;
}

function singleChoiceChips(name, choices, chosen) {
  return `<div class="chips">
    ${choices.map(([value, label]) => chip('radio', name, value, label, value === chosen)).join('')}
  </div>`;
}

function quickTimeButton(name, label, minutesAgo, pressed) {
  return `<button type="button" class="quiet" data-sets-time="${name}" data-minutes-ago="${minutesAgo}" aria-pressed="${pressed}">${label}</button>`;
}

function timeField(name, isoTime, { isNow }) {
  const value = isoTime ? toDateTimeInputValue(new Date(isoTime)) : '';
  return `<div class="chips">
      ${QUICK_TIMES.map(([label, minutesAgo]) => quickTimeButton(name, label, minutesAgo, isNow && minutesAgo === 0)).join('')}
    </div>
    <input type="datetime-local" name="${name}" value="${value}" aria-label="Date and time">`;
}

function medicationFields(entry, mode) {
  const answer = { true: 'yes', false: 'no' }[entry.tookMedication];
  const askWhetherItHelped = mode !== 'new';
  return `${singleChoiceChips('tookMedication', [['no', 'No'], ['yes', 'Yes']], answer)}
    <div class="shown-after-yes">
      <p class="sub-question">What was it?</p>
      ${optionChips('medications', entry.medications)}
      ${
        askWhetherItHelped
          ? `<p class="sub-question">Did it help?</p>
             ${singleChoiceChips('medicationHelped', HELPED_CHOICES, entry.medicationHelped)}`
          : ''
      }
    </div>`;
}

function cycleFields(entry, mode) {
  const dayField = `<label class="labelled-field">Day
      <input type="number" name="cycleDay" min="1" max="99" inputmode="numeric" value="${entry.cycleDay ?? ''}">
    </label>`;
  if (mode !== 'new') return dayField;
  return `${dayField}
    <label class="labelled-field">First day of your last period
      <input type="date" name="periodStart" value="${plausiblePeriodStart(new Date(entry.startedAt)) ?? ''}">
    </label>
    <p class="hint">Fill in that date once and the day is counted for you from then on.</p>`;
}

function plausibleCycleDay(periodStartValue, date) {
  if (!periodStartValue) return null;
  const day = cycleDayOn(periodStartValue, date);
  return day >= 1 && day <= LONGEST_PLAUSIBLE_CYCLE_DAYS ? day : null;
}

function plausiblePeriodStart(date) {
  const saved = store.periodStart();
  return plausibleCycleDay(saved, date) ? saved : null;
}

function timeFrom(form, name) {
  const value = form.elements[name].value;
  return value ? new Date(value).toISOString() : null;
}

function chosenOptions(form, group) {
  return new FormData(form).getAll(group);
}

function readMedication(form) {
  const data = new FormData(form);
  const tookMedication = { yes: true, no: false }[data.get('tookMedication')] ?? null;
  return {
    tookMedication,
    medications: tookMedication ? data.getAll('medications') : [],
    medicationHelped: tookMedication ? data.get('medicationHelped') : null,
  };
}

function readCycleDay(form) {
  const day = form.elements.cycleDay.valueAsNumber;
  return { cycleDay: Number.isFinite(day) ? day : null };
}

function readEntry(form, original, mode) {
  return MODES[mode].sections.reduce(
    (entry, section) => ({ ...entry, ...SECTIONS[section].read(form) }),
    original,
  );
}

function problemWith(entry, mode) {
  if (!entry.startedAt) return 'Please fill in when it started.';
  if (mode === 'followUp' && !entry.endedAt) return 'Please fill in when it went away.';
  if (entry.endedAt && entry.endedAt <= entry.startedAt) return 'The time it went away has to be after the time it started.';
  return null;
}

function addTypedOption(form, group) {
  const input = form.querySelector(`[data-new-option="${group}"]`);
  const label = input.value.trim();
  input.value = '';
  if (!label) return;
  const sameLabel = (option) => option.value.toLowerCase() === label.toLowerCase();
  const existing = [...form.querySelectorAll(`input[name="${group}"]`)].find(sameLabel);
  if (existing) {
    existing.checked = true;
    return;
  }
  form.querySelector(`[data-chips="${group}"]`).insertAdjacentHTML('beforeend', chip('checkbox', group, label, label, true));
  store.rememberCustomOption(group, label);
}

function addEveryTypedOption(form) {
  form.querySelectorAll('[data-new-option]').forEach((input) => addTypedOption(form, input.dataset.newOption));
}

function quickTimeButtons(form, name) {
  return form.querySelectorAll(`[data-sets-time="${name}"]`);
}

function setQuickTime(form, button) {
  const name = button.dataset.setsTime;
  const field = form.elements[name];
  field.value = toDateTimeInputValue(new Date(Date.now() - button.dataset.minutesAgo * MINUTE_MS));
  field.dispatchEvent(new Event('change', { bubbles: true }));
  markOnlyPressed(quickTimeButtons(form, name), button);
}

function releaseQuickTimes(form, name) {
  markOnlyPressed(quickTimeButtons(form, name), null);
}

function recountCycleDay(form) {
  const periodStartValue = form.elements.periodStart?.value;
  const startedAt = form.elements.startedAt?.value;
  if (!periodStartValue || !startedAt) return;
  form.elements.cycleDay.value = plausibleCycleDay(periodStartValue, new Date(startedAt)) ?? '';
}

function showProblem(form, problem) {
  const message = form.querySelector('.problem');
  message.textContent = problem;
  message.hidden = false;
  message.scrollIntoView({ block: 'center' });
}

function save(form, original, mode) {
  addEveryTypedOption(form);
  const entry = readEntry(form, original, mode);
  const problem = problemWith(entry, mode);
  if (problem) {
    showProblem(form, problem);
    return;
  }
  store.saveEntry(entry);
  if (form.elements.periodStart?.value) store.rememberPeriodStart(form.elements.periodStart.value);
  if (entry.endedAt) clearReminder(entry.id);
  else remindAboutOngoing(entry);
  backUpToDriveInBackground();
  showToast(MODES[mode].savedMessage);
  goHome();
}

function deleteAfterConfirming(entry) {
  if (!confirm('Delete this headache from the log?')) return;
  store.deleteEntry(entry.id);
  clearReminder(entry.id);
  backUpToDriveInBackground();
  showToast('Deleted.');
  goHome();
}

function draftFor(mode, id) {
  const now = new Date();
  if (mode === 'new') {
    return { ...newEntry(now), cycleDay: plausibleCycleDay(store.periodStart(), now) };
  }
  const saved = store.findEntry(id);
  if (saved && mode === 'followUp') return { ...saved, endedAt: now.toISOString() };
  return saved;
}

function formFor(entry, mode) {
  const { title, sections, saveLabel } = MODES[mode];
  return elementFrom(`
    <form class="entry-form" novalidate>
      <header class="screen-header">
        <a class="back" href="#/">‹ Back</a>
        <h1>${title}</h1>
      </header>
      ${sections.map((section) => SECTIONS[section].render(entry, mode)).join('')}
      <p class="problem" role="alert" hidden></p>
      <button type="submit" class="primary">${saveLabel}</button>
      ${mode === 'edit' ? '<button type="button" class="danger" data-delete>Delete this headache</button>' : ''}
    </form>`);
}

export function showEntryForm(screen, mode, id) {
  const entry = draftFor(mode, id);
  if (!entry) {
    goHome();
    return;
  }
  const form = formFor(entry, mode);

  form.addEventListener('click', (event) => {
    const quickTime = event.target.closest('[data-sets-time]');
    const addOption = event.target.closest('[data-add-option]');
    if (quickTime) setQuickTime(form, quickTime);
    if (addOption) addTypedOption(form, addOption.dataset.addOption);
    if (event.target.closest('[data-delete]')) deleteAfterConfirming(entry);
  });

  form.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !event.target.matches('[data-new-option]')) return;
    event.preventDefault();
    addTypedOption(form, event.target.dataset.newOption);
  });

  form.addEventListener('change', (event) => {
    const { name } = event.target;
    if (TIME_FIELDS.includes(name)) releaseQuickTimes(form, name);
    if (['periodStart', 'startedAt'].includes(name)) recountCycleDay(form);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    save(form, entry, mode);
  });

  screen.replaceChildren(form);
}
