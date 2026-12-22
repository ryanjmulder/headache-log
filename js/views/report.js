import { downloadFile, elementFrom, markOnlyPressed, showToast } from '../dom.js';
import { daysBefore, escapeHtml, toDateInputValue } from '../format.js';
import { buildReport, reportAsCsv, reportAsText } from '../report.js';
import * as store from '../store.js';

const DEFAULT_RANGE_DAYS = 30;

const QUICK_RANGES = [
  ['Last 30 days', DEFAULT_RANGE_DAYS],
  ['Last 3 months', 90],
  ['Last 6 months', 180],
  ['Everything', 'all'],
];

function quickRangeButton([label, days]) {
  const pressed = days === DEFAULT_RANGE_DAYS;
  return `<button type="button" class="quiet" data-days="${days}" aria-pressed="${pressed}">${label}</button>`;
}

function factList(facts) {
  return `<dl class="facts">
    ${facts.map(([label, value]) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`).join('')}
  </dl>`;
}

function reportHtml(report) {
  if (!report) return '<p class="empty">No headaches were logged in these dates.</p>';
  return `
    <h2 class="report-title">${escapeHtml(report.title)}</h2>
    <p class="report-period">${escapeHtml(report.period)}</p>
    <h3>Summary</h3>
    ${factList(report.summary)}
    <h3>Each headache</h3>
    ${report.headaches
      .map(
        ({ heading, facts }) => `<section class="report-headache">
          <h4>${escapeHtml(heading)}</h4>
          ${factList(facts)}
        </section>`,
      )
      .join('')}`;
}

function wasCancelledByUser(error) {
  return error.name === 'AbortError';
}

async function copyText(text) {
  await navigator.clipboard.writeText(text);
  showToast('Copied. Paste it into a message to your doctor.');
}

async function shareText(report) {
  const text = reportAsText(report);
  if (!navigator.share) {
    await copyText(text);
    return;
  }
  try {
    await navigator.share({ title: report.title, text });
  } catch (error) {
    if (!wasCancelledByUser(error)) throw error;
  }
}

async function shareSpreadsheet(report) {
  const file = new File([reportAsCsv(report)], 'headache-log.csv', { type: 'text/csv' });
  if (!navigator.canShare?.({ files: [file] })) {
    downloadFile(file);
    return;
  }
  try {
    await navigator.share({ title: report.title, files: [file] });
  } catch (error) {
    if (!wasCancelledByUser(error)) throw error;
  }
}

const SEND_ACTIONS = {
  share: shareText,
  copy: (report) => copyText(reportAsText(report)),
  print: () => window.print(),
  spreadsheet: shareSpreadsheet,
};

export function showReport(screen) {
  const today = new Date();
  const view = elementFrom(`
    <div class="report-screen">
      <header class="screen-header no-print">
        <a class="back" href="#/">‹ Back</a>
        <h1>Send to my doctor</h1>
      </header>
      <fieldset class="no-print">
        <legend>Which dates?</legend>
        <div class="chips">
          ${QUICK_RANGES.map(quickRangeButton).join('')}
        </div>
        <div class="date-range">
          <label class="labelled-field">From <input type="date" name="from" value="${toDateInputValue(daysBefore(today, DEFAULT_RANGE_DAYS))}"></label>
          <label class="labelled-field">To <input type="date" name="to" value="${toDateInputValue(today)}"></label>
        </div>
      </fieldset>
      <div class="send-actions no-print">
        <button type="button" class="primary" data-send="share">Share</button>
        <button type="button" class="quiet" data-send="copy">Copy text</button>
        <button type="button" class="quiet" data-send="print">Save as PDF or print</button>
        <button type="button" class="quiet" data-send="spreadsheet">Spreadsheet file</button>
      </div>
      <article class="report"></article>
    </div>`);

  const from = view.querySelector('[name="from"]');
  const to = view.querySelector('[name="to"]');
  const currentReport = () => buildReport(store.allEntries(), from.value, to.value);

  const refresh = () => {
    const report = currentReport();
    view.querySelector('.report').innerHTML = reportHtml(report);
    view.querySelectorAll('[data-send]').forEach((button) => {
      button.disabled = !report;
    });
  };

  const quickRanges = view.querySelectorAll('[data-days]');

  view.addEventListener('change', () => {
    markOnlyPressed(quickRanges, null);
    refresh();
  });

  view.addEventListener('click', async (event) => {
    const range = event.target.closest('[data-days]');
    const send = event.target.closest('[data-send]');
    if (range) {
      from.value = range.dataset.days === 'all' ? '' : toDateInputValue(daysBefore(today, Number(range.dataset.days)));
      to.value = toDateInputValue(today);
      markOnlyPressed(quickRanges, range);
      refresh();
    }
    if (send) {
      try {
        await SEND_ACTIONS[send.dataset.send](currentReport());
      } catch {
        showToast('That did not work on this phone. Try one of the other buttons.');
      }
    }
  });

  screen.replaceChildren(view);
  refresh();
}
