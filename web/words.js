// Shows the words Blood sends over the picture (src/web/scene.blood). Which
// words, and when, is Blood's choice. None of it takes a click from the canvas.

const LINE = 0;
const LIST = 1;
const NAMES = 2;
const SUMMARY = 3;

const lines = (text) => text.split('\n').filter((line) => line !== '');

function entry(tag, text) {
  const made = document.createElement(tag);
  made.textContent = text;
  return made;
}

export function showText({ slot, text }) {
  if (slot === LINE) {
    const at = document.getElementById('line');
    at.textContent = text;
    at.hidden = text === '';
  } else if (slot === LIST) {
    document.getElementById('finds').replaceChildren(...lines(text).map((line) => entry('li', line)));
  } else if (slot === SUMMARY) {
    const at = document.getElementById('summary');
    at.textContent = text;
    at.hidden = text === '';
  } else if (slot === NAMES) {
    // Each line is the place on the canvas, then the name.
    document.getElementById('names').replaceChildren(...lines(text).map((line) => {
      const [x, y, ...name] = line.split(' ');
      const made = entry('span', name.join(' '));
      made.style.left = `${Number(x)}px`;
      made.style.top = `${Number(y)}px`;
      return made;
    }));
  }
}
