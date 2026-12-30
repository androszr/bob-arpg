// Shows the words Blood sends over the picture (src/web/scene.blood). Which
// words, and when, is Blood's choice. None of it takes a click from the canvas.

const LINE = 0;
const LIST = 1;
const NAMES = 2;
const SUMMARY = 3;
const LESSON = 4;
const BAG = 5;

const lines = (text) => text.split('\n').filter((line) => line !== '');

function entry(tag, text) {
  const made = document.createElement(tag);
  made.textContent = text;
  return made;
}

// A line that starts with its find's rank: the rank's class, and the words.
function ranked(tag, line) {
  const made = entry(tag, line.slice(2));
  made.className = `rank-${Number(line[0])}`;
  return made;
}

// The backpack's panel, a line a row, its parts apart by `|` (src/web/bag.blood).
// A row carries its number, which a press sends back.
function panel(line) {
  const [kind, ...parts] = line.split('|');
  if (kind === 'n' || kind === 't' || kind === 'k') {
    const made = entry('div', parts.join('|'));
    made.className = `bag-${kind}`;
    return made;
  }
  const [row, rank, chosen, title, does] = parts;
  const made = entry('div', '');
  made.className = `bag-row bag-${kind}${chosen === '1' ? ' chosen' : ''}${rank === '-' ? '' : ` rank-${Number(rank)}`}`;
  made.dataset.row = String(Number(row));
  const words = entry('span', '');
  words.className = 'bag-words';
  const name = entry('span', title);
  name.className = 'bag-name';
  words.append(name);
  if (does !== '') {
    const what = entry('span', does);
    what.className = 'bag-does';
    words.append(what);
  }
  made.append(words);
  if (kind !== 'e') {
    const drop = entry('button', 'Drop');
    drop.tabIndex = -1;
    made.append(drop);
  }
  return made;
}

export function showText({ slot, text }) {
  if (slot === LINE) {
    const at = document.getElementById('line');
    at.textContent = text.slice(2);
    at.className = text === '' ? '' : `rank-${Number(text[0])}`;
    at.hidden = text === '';
  } else if (slot === LIST) {
    document.getElementById('finds').replaceChildren(...lines(text).map((line) => ranked('li', line)));
  } else if (slot === SUMMARY) {
    const at = document.getElementById('summary');
    at.textContent = text;
    at.hidden = text === '';
  } else if (slot === LESSON) {
    const at = document.getElementById('lesson');
    at.textContent = text;
    at.hidden = text === '';
  } else if (slot === BAG) {
    const at = document.getElementById('bag');
    at.replaceChildren(...lines(text).map(panel));
    at.hidden = text === '';
    // The panel lists what he wears; the list beside it would lie under it.
    document.getElementById('finds').hidden = text !== '';
  } else if (slot === NAMES) {
    // Each line is the place on the canvas, the rank, 1 on the find E takes,
    // then the words.
    document.getElementById('names').replaceChildren(...lines(text).map((line) => {
      const [x, y, rank, key, ...name] = line.split(' ');
      const made = entry('span', name.join(' '));
      made.className = `rank-${Number(rank)}`;
      if (key === '1') made.prepend(entry('b', 'E'));
      made.style.left = `${Number(x)}px`;
      made.style.top = `${Number(y)}px`;
      return made;
    }));
  }
}
