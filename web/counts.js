// The totals page: event, total and last day, from this browser's own storage.
import { tracker } from './analytics.js';

const rows = document.getElementById('rows');
const toggle = document.getElementById('toggle');

function show() {
  const counts = Object.entries(tracker.read().counts).sort(([a], [b]) => a.localeCompare(b));
  rows.replaceChildren(...counts.map(([event, count]) => {
    const row = document.createElement('tr');
    row.dataset.event = event;
    for (const text of [event, count?.total ?? 0, count?.last_day ?? '']) {
      const cell = document.createElement('td');
      cell.textContent = String(text);
      row.append(cell);
    }
    return row;
  }));
  document.getElementById('none').hidden = counts.length > 0;
  document.getElementById('off').hidden = !tracker.isOff();
  toggle.textContent = tracker.isOff() ? 'Start counting' : 'Stop counting';
}

document.getElementById('clear').addEventListener('click', () => { tracker.clear(); show(); });
toggle.addEventListener('click', () => { tracker.setOff(!tracker.isOff()); show(); });
show();
