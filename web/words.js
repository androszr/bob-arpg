// Shows the words Blood sends over the picture (src/web/scene.blood). Which
// words, and when, is Blood's choice. None of it takes a click from the canvas.

const LINE = 0;
const LIST = 1;
const NAMES = 2;
const SUMMARY = 3;
const LESSON = 4;
const BAG = 5;
const PICTURES = 6;
const DRESSED = 7;
const TOUCH = 8;
const HITS = 9;
// The most numbers of heavy hits at once (src/web/numbers.blood).
const MOST_HITS = 12;

// The panel's slots: the ten places, then the backpack's twelve.
const PLACES = 10;
const SLOTS = 22;
// The find whose picture stands, very faint, in each empty worn slot.
const FAINT = [7, 10, 15, 9, 11, 18, 21, 24, 27, 28];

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

// A number of a line, NaN for none. An empty word is none.
const numberOf = (word) => (word.trim() === '' ? Number.NaN : Number(word));
const wholeIn = (word, lo, hi) => {
  const value = numberOf(word);
  return Number.isInteger(value) && value >= lo && value <= hi ? value : null;
};
// The sheet of a small screen (web/page.css): after a touch, or in a window
// narrower than 760 or lower than 480. Else the computer's full panel.
export const sheetAsked = (touch, width, height) => touch || width < 760 || height < 480;

const rankOf = (word) => (word === '-' ? null : wholeIn(word, 0, 2));
const rankFine = (word) => word === '-' || rankOf(word) !== null;

// The pictures of the finds and of dressed Bob (src/web/pictures.blood), a line
// each: `<no>|<turn>|<side>|<x> <y> <w> <h> <colour>;...`. A line that breaks a
// rule is left out.
export function readPictures(text) {
  const made = [];
  for (const line of lines(text)) {
    const parts = line.split('|');
    if (parts.length !== 4) continue;
    const no = wholeIn(parts[0], 0, 30);
    const turn = numberOf(parts[1]);
    const side = numberOf(parts[2]);
    if (no === null || !Number.isFinite(turn) || !Number.isFinite(side) || side <= 0) continue;
    const rects = [];
    let good = true;
    for (const part of parts[3].split(';')) {
      if (part === '') continue;
      const words = part.split(' ');
      const numbers = words.slice(0, 4).map(numberOf);
      if (words.length !== 5 || !numbers.every(Number.isFinite) || !/^[0-9a-f]{6}$/.test(words[4])) {
        good = false;
        break;
      }
      rects.push([...numbers, words[4]]);
    }
    if (good) made.push({ no, turn, side, rects });
  }
  return made;
}

// Each line is the middle on the canvas, the strength in 100 and the damage. The
// numbers move in every picture, so their elements are kept and filled again.
function showHits(rows) {
  const at = document.getElementById('hits');
  while (at.children.length < rows.length) at.append(entry('span', ''));
  [...at.children].forEach((made, i) => {
    made.hidden = i >= rows.length;
    if (made.hidden) return;
    const [x, y, opacity, amount] = rows[i].split(' ');
    made.textContent = amount;
    made.style.left = `${Number(x)}px`;
    made.style.top = `${Number(y)}px`;
    made.style.opacity = String(Number(opacity) / 100);
  });
}

// The panel's words (src/web/bag.blood), a line each, its parts apart by `|`. A
// line that breaks a rule is left out.
export function readPanel(text) {
  const panel = { filled: '', slots: [], count: '', asking: false, info: [], keys: '', head: null, words: [], off: [] };
  for (const line of lines(text)) {
    const [kind, ...parts] = line.split('|');
    if (kind === 'b' && parts.length === 1) {
      panel.filled = parts[0];
    } else if (kind === 'n' && parts.length === 1) {
      panel.count = parts[0];
    } else if (kind === 'r') {
      panel.asking = parts[0] === '1';
    } else if (kind === 'h' && parts.length === 3) {
      if (rankFine(parts[0])) panel.head = { rank: rankOf(parts[0]), word: parts[1], title: parts[2] };
    } else if (kind === 'w') {
      panel.words.push(parts.join('|'));
    } else if (kind === 'o' && parts.length === 2) {
      panel.off = parts;
    } else if (kind === 'k') {
      panel.keys = parts.join('|');
    } else if (kind === 's' && parts.length === 5) {
      const slot = wholeIn(parts[0], 0, SLOTS - 1);
      const find = wholeIn(parts[1], 0, 30);
      if (slot === null || find === null || !rankFine(parts[2]) || !['0', '1'].includes(parts[3])) continue;
      panel.slots.push({ slot, find, rank: rankOf(parts[2]), chosen: parts[3] === '1', label: parts[4] });
    } else if (kind === 'i' && parts.length === 6) {
      const [heading, rank, name, what, lead, does] = parts;
      if (!rankFine(rank)) continue;
      panel.info.push({ heading, rank: rankOf(rank), name, what, lead, text: does });
    }
  }
  return panel;
}

// An inked picture as Blood makes it (src/web/forge.blood): its find's number
// and its side as 32-bit numbers, then red, green, blue and cover for each spot,
// the top row first. Nothing when it is not all there.
export function readInk(bytes) {
  if (bytes.length < 8) return null;
  const head = new DataView(bytes.buffer, bytes.byteOffset, 8);
  const no = head.getUint32(0, true);
  const side = head.getUint32(4, true);
  if (no < 1 || no > 30 || side < 1 || side > 1024 || bytes.length !== 8 + side * side * 4) return null;
  return { no, side, rgba: bytes.subarray(8) };
}

// What a slot shows: the find in it, or the faint one of an empty worn slot;
// in ink only for a find that is there and whose inked picture is kept.
export function slotInk(slot, find, kept) {
  return { shown: find || (slot < PLACES ? FAINT[slot] : 0), ink: find !== 0 && kept.has(find) };
}

// The inked pictures by their finds' numbers, each on a canvas of its own.
const inked = new Map();
// The side of a slot's canvas, and the share left free on each side of it.
const INK_SIDE = 192;
const INK_MARGIN = 0.09;

// Keeps a made picture and puts it into the open backpack at once. Answers
// whether it was one.
export function keepInk(bytes) {
  const picture = readInk(bytes);
  if (!picture) return false;
  const canvas = document.createElement('canvas');
  canvas.width = picture.side;
  canvas.height = picture.side;
  const paint = canvas.getContext('2d');
  const image = paint.createImageData(picture.side, picture.side);
  image.data.set(picture.rgba);
  paint.putImageData(image, 0, 0);
  inked.set(picture.no, canvas);
  const at = document.getElementById('bag');
  if (made && !at.hidden) showPanel(at, said);
  return true;
}

// A slot's own canvas of an inked picture: a find may be worn and carried at
// once. Its paper is web/page.css's.
function inkedPicture(no) {
  const canvas = document.createElement('canvas');
  canvas.className = 'bag-ink';
  canvas.width = INK_SIDE;
  canvas.height = INK_SIDE;
  const paint = canvas.getContext('2d');
  paint.imageSmoothingQuality = 'high';
  const margin = INK_SIDE * INK_MARGIN;
  paint.drawImage(inked.get(no), margin, margin, INK_SIDE - 2 * margin, INK_SIDE - 2 * margin);
  return canvas;
}

// The finds that are drawn in ink, as src/web/items.blood names them.
export const INKED_FINDS = [7, 15, 9, 19, 13, 25, 29, 2, 20, 1];

// The find to make next, for the maker: one in a slot that is drawn in ink and
// not made yet, the chosen slot's first; 0 for none.
export function inkWanted() {
  const waiting = made?.slots.filter((one) => {
    const no = Number(one.dataset.find);
    return one.className.includes(' full') && INKED_FINDS.includes(no) && !inked.has(no);
  }) ?? [];
  const first = waiting.find((one) => one.className.includes(' chosen')) ?? waiting[0];
  return first ? Number(first.dataset.find) : 0;
}

// The pictures as they last came: the finds' by their numbers, and Bob's.
const finds = new Map();
let bob = null;
// The panel's elements, made once: later words only change them.
let made = null;
// The panel's words as they last came.
let said = '';

function element(tag, name, text = '') {
  const one = entry(tag, text);
  one.className = name;
  return one;
}

// The name under which the browser makes a picture's parts, asked of the browser
// itself: it looks like an address, and the game's files hold none.
let space = null;
function part(tag) {
  space ??= document.createRange().createContextualFragment('<svg></svg>').firstChild.namespaceURI;
  return document.createElementNS(space, tag);
}

// A picture as an svg, or nothing.
function drawn(picture) {
  const svg = part('svg');
  if (!picture) return svg;
  const { side, turn, rects } = picture;
  svg.setAttribute('viewBox', `0 0 ${side} ${side}`);
  // Upright parts are drawn on whole screen pixels, or a faint line shows where
  // two meet; a leaning sword keeps its smooth edge.
  if (turn === 0) svg.setAttribute('shape-rendering', 'crispEdges');
  const group = part('g');
  group.setAttribute('transform', `rotate(${turn} ${side / 2} ${side / 2})`);
  for (const [x, y, width, height, colour] of rects) {
    const rect = part('rect');
    for (const [name, value] of Object.entries({ x, y, width, height })) rect.setAttribute(name, String(value));
    rect.setAttribute('fill', `#${colour}`);
    group.append(rect);
  }
  svg.append(group);
  return svg;
}

// A button of the sheet: what it asks is in `data-act` (web/main.js).
function act(name, act, text = '') {
  const button = element('button', name, text);
  button.type = 'button';
  button.tabIndex = -1;
  button.dataset.act = act;
  return button;
}

function build(at) {
  if (made?.at === at) return made;
  const top = element('div', 'bag-top');
  const filled = element('span', 'bag-filled');
  top.append(element('span', '', 'Bob'), filled);
  const stand = element('div', 'bag-stand');
  const slots = [];
  const labels = [];
  for (let n = 0; n < SLOTS; n += 1) {
    const slot = element('div', `bag-slot bag-s${n}`);
    slot.dataset.slot = String(n);
    slot.setAttribute('role', 'img');
    slot.append(drawn(null));
    slots.push(slot);
    if (n < PLACES) labels.push(element('div', `bag-lab bag-l${n}`));
  }
  const count = element('div', 'bag-count');
  count.setAttribute('aria-live', 'polite');
  const info = element('div', 'bag-info');
  info.setAttribute('aria-live', 'polite');
  const keys = element('div', 'bag-keys');
  const drop = element('button', 'bag-drop', 'X');
  drop.tabIndex = -1;
  drop.title = 'Drop';
  drop.setAttribute('aria-label', 'Drop');
  // The sheet's own: the short words, the buttons and the closing mark.
  const say = element('div', 'bag-say');
  say.setAttribute('aria-live', 'polite');
  const wear = act('bag-wear', 'wear');
  const letGo = act('bag-let', 'drop');
  const off = [act('bag-off', 'off'), act('bag-off', 'off')];
  const keep = act('bag-keep', 'keep');
  keep.setAttribute('aria-label', 'Keep both rings');
  const acts = element('div', 'bag-acts');
  const shut = act('bag-shut', 'shut');
  shut.setAttribute('aria-label', 'Close the backpack');
  at.replaceChildren(top, stand, ...slots, ...labels, count, info, keys, say, acts, shut);
  made = {
    at, filled, stand, slots, labels, count, info, keys, drop, say, wear, letGo, off, keep, acts, shut,
    told: null, bob: undefined, short: null,
  };
  return made;
}

// One column of the details.
function column(parts) {
  const box = element('div', 'bag-column');
  for (const { heading, rank, name, what, lead, text } of parts) {
    const ranked = rank === null ? '' : `rank-${rank}`;
    if (heading !== '') box.append(element('small', '', heading));
    if (name !== '' && what === '') {
      // One of two worn rings: its mark and name, then what it does.
      box.append(element('i', `bag-ring ${ranked}`, name), element('span', 'bag-does', text));
      continue;
    }
    if (name !== '') {
      const title = element('h3', '');
      title.append(element('b', ranked), element('span', '', name));
      box.append(title, element('small', '', what));
    }
    if (lead !== '') box.append(element('i', '', lead));
    box.append(element('span', 'bag-does', text));
  }
  return box;
}

// The short words and the buttons. The full panel has none: they are emptied.
function showSheet(view, panel, sheet) {
  const { say, acts, wear, letGo, off, keep, shut } = view;
  if (!sheet) {
    say.replaceChildren();
    acts.replaceChildren();
    shut.textContent = '';
    view.short = null;
    return;
  }
  shut.textContent = '\u2715';
  const told = JSON.stringify([panel.head, panel.words, panel.asking]);
  if (view.short !== told) {
    view.short = told;
    const parts = [];
    if (panel.head) {
      const { rank, word, title } = panel.head;
      const head = element('h3', 'bag-head');
      if (rank !== null) head.append(element('b', `rank-${rank}`));
      head.append(element('span', '', title));
      // The rank's word is not seen, only read out.
      if (word !== '') head.append(element('span', 'bag-unseen', `, ${word}`));
      parts.push(head);
    }
    parts.push(...panel.words.map((words, i) => element('span', panel.asking && i === 0 ? 'bag-line bag-asks' : 'bag-line', words)));
    say.replaceChildren(...parts);
  }
  const chosen = panel.slots.find((slot) => slot.chosen);
  let buttons;
  if (panel.asking && panel.off.length === 2) {
    off.forEach((button, i) => {
      button.textContent = `Off: ${panel.off[i]}`;
      button.dataset.row = String(PLACES - 2 + i);
    });
    keep.textContent = '\u2715';
    buttons = [...off, keep];
  } else {
    const worn = Boolean(chosen?.find) && chosen.slot < PLACES;
    wear.textContent = worn ? 'Worn' : 'Wear';
    letGo.textContent = 'Drop';
    wear.disabled = !chosen?.find || worn;
    letGo.disabled = !chosen?.find;
    for (const button of [wear, letGo]) button.dataset.row = String(chosen?.slot ?? 0);
    buttons = [wear, letGo];
  }
  // Put back only when the kind changes, so that a finger down stays on its button.
  // When it did is noted: a double tap must not land on the new one (web/main.js).
  if (buttons.length !== acts.children.length || acts.children[0] !== buttons[0]) {
    if (acts.children.length > 0) acts.dataset.since = String(performance.now());
    acts.replaceChildren(...buttons);
  }
  acts.className = panel.asking ? 'bag-acts two' : 'bag-acts';
}

// Which version the panel is in, asked on opening, when the window changes and
// when fingers take over or give the game back.
export function fitBag() {
  const at = document.getElementById('bag');
  const sheet = sheetAsked(document.body.classList.contains('touch'), window.innerWidth, window.innerHeight);
  if (at.classList.contains('sheet') === sheet) return;
  at.classList.toggle('sheet', sheet);
  if (!at.hidden) showPanel(at, said);
}

function showPanel(at, text) {
  said = text;
  const panel = readPanel(text);
  const view = build(at);
  view.filled.textContent = panel.filled;
  // Written only when it changes, so that it is read out once.
  if (view.count.textContent !== panel.count) view.count.textContent = panel.count;
  view.keys.textContent = panel.keys;
  at.dataset.asking = panel.asking ? '1' : '';
  let chosen = null;
  for (const { slot, find, rank, chosen: isChosen, label } of panel.slots) {
    const one = view.slots[slot];
    const worn = slot < PLACES;
    const ring = panel.asking && (slot === 8 || slot === 9);
    one.className = `bag-slot bag-s${slot}${worn ? ' bag-worn' : ''}${find ? ' full' : ''}${rank === null ? '' : ` rank-${rank}`}`
      + `${isChosen ? ' chosen' : ''}${ring ? ' ask' : ''}`;
    one.setAttribute('aria-label', label);
    if (isChosen) one.setAttribute('aria-current', 'true');
    else one.removeAttribute('aria-current');
    if (worn) view.labels[slot].textContent = label.split(':')[0];
    const { shown, ink } = slotInk(slot, find, inked);
    const key = ink || finds.has(shown) ? String(shown) : '0';
    const inkKey = ink ? '1' : '0';
    if (one.dataset.find !== key || one.dataset.ink !== inkKey) {
      one.dataset.find = key;
      one.dataset.ink = inkKey;
      one.firstChild.replaceWith(ink ? inkedPicture(shown) : drawn(finds.get(shown)));
    }
    if (isChosen && find && !panel.asking) chosen = one;
  }
  if (chosen === null) view.drop.remove();
  else if (view.drop.parentNode !== chosen) chosen.append(view.drop);
  if (view.bob !== bob) {
    view.bob = bob;
    view.stand.replaceChildren(drawn(bob));
  }
  const told = JSON.stringify(panel.info);
  if (view.told !== told) {
    view.told = told;
    // A line with no heading goes on in the column before it.
    const columns = [];
    for (const part of panel.info) {
      if (part.heading === '' && columns.length > 0) columns[columns.length - 1].push(part);
      else columns.push([part]);
    }
    view.info.replaceChildren(...columns.map(column));
    view.info.className = columns.length === 1 ? 'bag-info one' : 'bag-info';
  }
  showSheet(view, panel, at.classList.contains('sheet'));
}

// What the buttons show by touch, a line each (src/web/scene.blood).
function showButtons(text) {
  const rows = lines(text);
  const take = rows.find((line) => line.startsWith('take '));
  const found = document.getElementById('t-take');
  found.hidden = take === undefined;
  found.textContent = take === undefined ? '' : `Take ${take.slice(5)}`;
  document.getElementById('t-after').hidden = !rows.includes('done');
  document.getElementById('t-skip').hidden = !rows.includes('skip');
  document.getElementById('t-flare').classList.toggle('waiting', !rows.includes('flare'));
}

// By touch a name beside a find in the picture stays whole: a narrow screen
// would cut it at an edge. Also asked when fingers take over or give the game
// back, and when the window changes, since a find that lies still is not named
// again.
export function fitNames() {
  const touch = document.body?.classList.contains('touch');
  for (const made of document.getElementById('names').children) {
    const x = Number(made.dataset.x);
    made.style.left = `${x}px`;
    if (!touch || x < 0 || x > window.innerWidth) continue;
    const box = made.getBoundingClientRect();
    const past = Math.max(0, box.right - window.innerWidth) || Math.min(0, box.left);
    if (past !== 0) made.style.left = `${x - past}px`;
  }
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
    // The page counts the openings, so that a pointer's slot is new in each.
    if (at.hidden && text !== '') at.dataset.opening = String(Number(at.dataset.opening ?? 0) + 1);
    if (text !== '') {
      // Only as it opens: new words must not move the panel under a press.
      if (at.hidden) fitBag();
      showPanel(at, text);
    }
    at.hidden = text === '';
    // The panel shows what he wears; the list beside the fight is put away.
    document.getElementById('finds').hidden = text !== '';
  } else if (slot === PICTURES) {
    finds.clear();
    for (const picture of readPictures(text)) finds.set(picture.no, picture);
  } else if (slot === DRESSED) {
    bob = readPictures(text)[0] ?? null;
  } else if (slot === TOUCH) {
    showButtons(text);
  } else if (slot === HITS) {
    showHits(lines(text).slice(0, MOST_HITS));
  } else if (slot === NAMES) {
    // Each line is the place on the canvas, the rank, 1 on the find E takes,
    // then the words.
    document.getElementById('names').replaceChildren(...lines(text).map((line) => {
      const [x, y, rank, key, ...name] = line.split(' ');
      const made = entry('span', name.join(' '));
      made.className = `rank-${Number(rank)}`;
      if (key === '1') made.prepend(entry('b', 'E'));
      made.dataset.x = String(Number(x));
      made.style.left = `${Number(x)}px`;
      made.style.top = `${Number(y)}px`;
      return made;
    }));
    // Measured once they are on the page; with keys and mouse nothing moves.
    if (document.body?.classList.contains('touch')) fitNames();
  }
}
