/*
  split-text.js - cuts a headline into words, so each word can slide up on its own.
  Every word is wrapped in two spans: an outer "mask" that hides anything outside it,
  and the word itself. When the word starts pushed down (translateY 110%), it is hidden
  by the mask; sliding it back up makes it appear, like a line of type being set.
  Used by js/story/reveals.js. The styles for .split-mask and .split-word are in css/motion.css.
*/

// Wrap the words of one text node. Spaces stay as normal text, so lines still wrap naturally.
function wrapWordsInTextNode(textNode) {
  const parts = textNode.textContent.split(/(\s+)/);
  const fragment = document.createDocumentFragment();

  parts.forEach((part) => {
    if (part === '') {
      return;
    }
    if (/^\s+$/.test(part)) {
      fragment.append(document.createTextNode(' '));
      return;
    }
    const mask = document.createElement('span');
    mask.className = 'split-mask';
    const word = document.createElement('span');
    word.className = 'split-word';
    word.textContent = part;
    mask.append(word);
    fragment.append(mask);
  });

  textNode.replaceWith(fragment);
}

// Go through an element and everything inside it (like <em> and <p>), wrapping all words.
function wrapWordsInElement(element) {
  Array.from(element.childNodes).forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      if (child.textContent.trim() !== '') {
        wrapWordsInTextNode(child);
      }
    } else if (child.nodeType === Node.ELEMENT_NODE && child.tagName !== 'BR') {
      wrapWordsInElement(child);
    }
  });
}

/*
  Split an element into words and return them, grouped by line.
  Lines are found by looking at where each word sits vertically: words with the same
  top position are on the same line. Returns an array of lines, each an array of word spans.
*/
export function splitIntoLines(element) {
  if (!element.hasAttribute('data-split-done')) {
    wrapWordsInElement(element);
    element.setAttribute('data-split-done', '');
  }

  const words = Array.from(element.querySelectorAll('.split-word'));
  const lines = [];
  let currentTop = null;

  words.forEach((word) => {
    const top = Math.round(word.parentElement.offsetTop);
    if (currentTop === null || Math.abs(top - currentTop) > 4) {
      lines.push([]);
      currentTop = top;
    }
    lines[lines.length - 1].push(word);
  });

  return lines;
}
