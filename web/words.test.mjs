// The panel's and the pictures' text as web/words.js reads it
// (src/web/bag.blood, src/web/pictures.blood), without a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INKED_FINDS, inkWanted, keepInk, readInk, readPanel, readPictures, sheetAsked, showText, slotInk } from './words.js';

const PANEL = [
  'b|2 of 10 places filled',
  's|0|7|0|0|Sword: Whetstone, Pebble',
  's|1|0|-|0|Armor: empty',
  's|10|8|1|1|Backpack: Nicked Edge, Shell, Sword',
  'n|Backpack, 1 of 12',
  'r|1',
  'i|In the backpack|1|Nicked Edge|Shell · Sword|▲ You gain|8 in 100 more heavy hits',
  'i|Helmet, worn now|-||||Nothing: you lose nothing',
  'k|W A S D choose',
].join('\n') + '\n';

test('a good panel is read', () => {
  const panel = readPanel(PANEL);
  assert.equal(panel.filled, '2 of 10 places filled');
  assert.equal(panel.count, 'Backpack, 1 of 12');
  assert.equal(panel.keys, 'W A S D choose');
  assert.equal(panel.asking, true);
  assert.deepEqual(panel.slots, [
    { slot: 0, find: 7, rank: 0, chosen: false, label: 'Sword: Whetstone, Pebble' },
    { slot: 1, find: 0, rank: null, chosen: false, label: 'Armor: empty' },
    { slot: 10, find: 8, rank: 1, chosen: true, label: 'Backpack: Nicked Edge, Shell, Sword' },
  ]);
  assert.deepEqual(panel.info, [
    { heading: 'In the backpack', rank: 1, name: 'Nicked Edge', what: 'Shell · Sword', lead: '▲ You gain',
      text: '8 in 100 more heavy hits' },
    { heading: 'Helmet, worn now', rank: null, name: '', what: '', lead: '', text: 'Nothing: you lose nothing' },
  ]);
});

test('a slot past 21, a number that is none and a short line are left out', () => {
  const panel = readPanel([
    's|22|1|0|0|x', 's|-1|1|0|0|x', 's|1.5|1|0|0|x', 's|a|1|0|0|x', 's|2|none|0|0|x', 's|3|1|9|0|x', 's|4|1|0', 's|5|1|0|0|a|b',
    's|6|0|-|0|ok', 'i|short|1|line', 'z|what', '',
  ].join('\n'));
  assert.deepEqual(panel.slots.map((slot) => slot.slot), [6]);
  assert.deepEqual(panel.info, []);
  assert.equal(panel.asking, false);
});

test('good pictures are read', () => {
  const made = readPictures('7|36|1250|100 200 300 400 e0e0e0;500 600 700 800 090909;\n0|0|2100|1 2 3 4 2e7d3a\n');
  assert.deepEqual(made, [
    { no: 7, turn: 36, side: 1250, rects: [[100, 200, 300, 400, 'e0e0e0'], [500, 600, 700, 800, '090909']] },
    { no: 0, turn: 0, side: 2100, rects: [[1, 2, 3, 4, '2e7d3a']] },
  ]);
});

test('a bad colour or a number that is none leaves the line out', () => {
  const good = '1|0|500|1 2 3 4 ffffff';
  for (const bad of [
    '2|0|500|1 2 3 4 red', '2|0|500|1 2 3 4 fffffff', '2|0|500|1 2 3 4 url(#x)', '2|0|500|1 x 3 4 ffffff',
    '2|0|500|1 2 3 ffffff', '2|0|NaN|1 2 3 4 ffffff', '2|0|Infinity|1 2 3 4 ffffff', '31|0|500|1 2 3 4 ffffff',
    '2|y|500|1 2 3 4 ffffff', '2|0|500', '2|0|0|1 2 3 4 ffffff',
  ]) {
    assert.deepEqual(readPictures(`${bad}\n${good}`).map((one) => one.no), [1], bad);
  }
});

test('the numbers over heavy hits fill the same elements again and put away the rest', () => {
  const element = () => ({ children: [], style: {}, hidden: false, textContent: '', append(one) { this.children.push(one); } });
  const hits = element();
  const before = globalThis.document;
  globalThis.document = { createElement: element, getElementById: (id) => (id === 'hits' ? hits : null) };
  try {
    showText({ slot: 9, text: '100 200 100 25\n-5 40 50 7\n' });
    const [first, second] = hits.children;
    assert.deepEqual([first.textContent, first.style], ['25', { left: '100px', top: '200px', opacity: '1' }]);
    assert.deepEqual([second.textContent, second.style], ['7', { left: '-5px', top: '40px', opacity: '0.5' }]);
    showText({ slot: 9, text: '1 2 100 3\n' });
    assert.equal(hits.children[0], first);
    assert.deepEqual([first.textContent, first.hidden, second.hidden], ['3', false, true]);
    showText({ slot: 9, text: '' });
    assert.ok(hits.children.every((one) => one.hidden));
    showText({ slot: 9, text: '1 2 100 3\n'.repeat(20) });
    assert.equal(hits.children.length, 12);
  } finally {
    globalThis.document = before;
  }
});

test('the sheet is for fingers and for a small window, the full panel for the rest', () => {
  assert.equal(sheetAsked(true, 1600, 900), true);
  assert.equal(sheetAsked(false, 759, 900), true);
  assert.equal(sheetAsked(false, 760, 900), false);
  assert.equal(sheetAsked(false, 1200, 479), true);
  assert.equal(sheetAsked(false, 1200, 480), false);
  assert.equal(sheetAsked(false, 1024, 640), false);
});

test("the sheet's heading, short words and ring names are read", () => {
  const panel = readPanel('h|1|Shell|Nicked Edge\nw|▲ more heavy hits\nw|▼ a | b\no|Grit Ring|Dew Ring\n');
  assert.deepEqual(panel.head, { rank: 1, word: 'Shell', title: 'Nicked Edge' });
  assert.deepEqual(panel.words, ['▲ more heavy hits', '▼ a | b']);
  assert.deepEqual(panel.off, ['Grit Ring', 'Dew Ring']);
  const none = readPanel('h|-||Helmet\nh|9|x|bad\no|one\n');
  assert.deepEqual([none.head, none.words, none.off], [{ rank: null, word: '', title: 'Helmet' }, [], []]);
});

// A made picture as Blood hands it over: the number, the side, then the spots.
function inkOf(no, side, cut = 0) {
  const bytes = new Uint8Array(8 + side * side * 4 - cut);
  new DataView(bytes.buffer).setUint32(0, no, true);
  new DataView(bytes.buffer).setUint32(4, side, true);
  return bytes;
}

test('an inked picture is kept by its number, a cut-off one refused', () => {
  assert.equal(readInk(inkOf(7, 4)).no, 7);
  assert.equal(readInk(inkOf(7, 4)).rgba.length, 64);
  assert.equal(readInk(inkOf(7, 4, 1)), null);
  assert.equal(readInk(inkOf(0, 4)), null);
  assert.equal(readInk(inkOf(31, 4)), null);
  assert.equal(readInk(new Uint8Array(5)), null);
});

test('a filled slot takes the canvas, an empty one keeps the faint picture', () => {
  // Faint 7 in the empty weapon slot, then 7 put on, then dropped again.
  assert.deepEqual(slotInk(0, 0, new Set([7])), { shown: 7, ink: false });
  assert.deepEqual(slotInk(0, 7, new Set([7])), { shown: 7, ink: true });
  assert.deepEqual(slotInk(0, 0, new Set([7])), { shown: 7, ink: false });
  assert.deepEqual(slotInk(0, 7, new Set()), { shown: 7, ink: false });
  assert.deepEqual(slotInk(10, 0, new Set([7])), { shown: 0, ink: false });
});

test('a find put into the empty place with its number becomes ink, and faint again when it goes', () => {
  const element = (tag) => ({
    tag, children: [], style: {}, dataset: {}, attributes: {}, className: '', textContent: '', hidden: false,
    classList: { contains: () => false, toggle: () => {} }, parentNode: null,
    get firstChild() { return this.children[0]; },
    append(...more) { for (const one of more) { one.parentNode = this; this.children.push(one); } },
    replaceChildren(...more) { this.children = []; this.append(...more); },
    replaceWith(one) { const all = this.parentNode.children; all[all.indexOf(this)] = one; one.parentNode = this.parentNode; },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
    remove() {},
    getContext: () => ({ drawImage() {}, putImageData() {}, createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) }),
  });
  const ids = { bag: element('div'), finds: element('div') };
  ids.bag.hidden = true;
  const before = { document: globalThis.document, window: globalThis.window };
  globalThis.window = { innerWidth: 1600, innerHeight: 900 };
  globalThis.document = {
    createElement: element, createElementNS: (_, tag) => element(tag), body: { classList: { contains: () => false } },
    getElementById: (id) => ids[id],
    createRange: () => ({ createContextualFragment: () => ({ firstChild: { namespaceURI: 'svg' } }) }),
  };
  try {
    showText({ slot: 6, text: [3, 7, 15, 19].map((no) => `${no}|0|500|1 2 3 4 ffffff`).join('\n') });
    const slot = () => ids.bag.children.find((one) => one.dataset.slot === '0');
    showText({ slot: 5, text: 's|0|0|-|0|Sword: empty\n' });
    assert.deepEqual([slot().firstChild.tag, slot().dataset.find, slot().dataset.ink], ['svg', '7', '0']);
    showText({ slot: 5, text: 's|0|7|0|0|Sword: Whetstone, Pebble\n' });
    assert.equal(inkWanted(), 7);
    assert.equal(keepInk(inkOf(7, 4)), true);
    assert.deepEqual([slot().firstChild.tag, slot().dataset.find, slot().dataset.ink], ['canvas', '7', '1']);
    assert.equal(inkWanted(), 0);
    showText({ slot: 5, text: 's|0|0|-|0|Sword: empty\n' });
    assert.deepEqual([slot().firstChild.tag, slot().dataset.find, slot().dataset.ink], ['svg', '7', '0']);
    // A find that is never drawn, worn and chosen, hides no later one.
    showText({ slot: 5, text: 's|0|3|0|1|Sword: x\ns|10|15|0|0|Backpack: y\n' });
    assert.equal(inkWanted(), 15);
    showText({ slot: 5, text: 's|0|3|0|0|Sword: x\ns|10|15|0|0|Backpack: y\ns|11|19|1|1|Backpack: z\n' });
    assert.equal(inkWanted(), 19);
    // Made while the backpack is closed: the slot still says no ink.
    ids.bag.hidden = true;
    keepInk(inkOf(19, 4));
    assert.equal(inkWanted(), 15);
  } finally {
    globalThis.document = before.document;
    globalThis.window = before.window;
  }
});

test('the page and the game name the same ten finds', () => {
  const blood = readFileSync(new URL('../src/web/items.blood', import.meta.url), 'utf8');
  const named = /INKED_FINDS: \[u32; 10\] = \[([^\]]*)\]/.exec(blood)[1];
  assert.deepEqual(INKED_FINDS, named.split(',').map(Number));
});
