import { initExperienceFlow } from './flow.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const flow = initExperienceFlow({ root: document.querySelector('#workspace'), reduce: reduced });

const field = document.querySelector('#prompt');
const overlay = document.querySelector('#placeholder');
const label = overlay.textContent;
let timer;
function paintPrompt() {
  clearTimeout(timer);
  overlay.replaceChildren();
  if (document.body.classList.contains('has-conversation') || document.hidden || field.value || field === document.activeElement || reduced.matches) {
    overlay.textContent = label;
    return;
  }
  Array.from(label).forEach((letter, index) => {
    const glyph = document.createElement('span');
    glyph.textContent = letter;
    glyph.style.animationDelay = (index * 48) + 'ms';
    overlay.append(glyph);
  });
  const caret = document.createElement('i');
  caret.style.setProperty('--travel', label.length + 'em');
  caret.style.setProperty('--steps', label.length);
  overlay.append(caret);
  timer = setTimeout(paintPrompt, 5700);
}
for (const event of ['focus', 'blur', 'input']) field.addEventListener(event, paintPrompt);
reduced.addEventListener('change', paintPrompt);
document.addEventListener('visibilitychange', paintPrompt);
new MutationObserver(() => {
  flow.sync();
  paintPrompt();
}).observe(document.body, {attributes: true, attributeFilter: ['data-stage']});
paintPrompt();
