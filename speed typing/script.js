const WORD_POOL = [
  "the","be","to","of","and","a","in","that","have","it","for","not","on","with",
  "he","as","you","do","at","this","but","his","by","from","they","we","say","her",
  "she","or","an","will","my","one","all","would","there","their","what","so","up",
  "out","if","about","who","get","which","go","me","when","make","can","like","time",
  "no","just","him","know","take","people","into","year","your","good","some","could",
  "them","see","other","than","then","now","look","only","come","its","over","think",
  "also","back","after","use","two","how","our","work","first","well","way","even",
  "new","want","because","any","these","give","day","most","us","great","between",
  "need","large","often","hand","high","place","hold","turn","during","long","since",
  "sound","line","set","right","clear","state","open","seem","together","next","white",
  "children","begin","got","walk","example","ease","paper","group","always","music",
  "those","both","mark","book","letter","until","mile","river","car","feet","care",
  "second","enough","plain","girl","usual","young","ready","above","ever","red","list"
];

// ─── State ────────────────────────────────────────────────────────────────────
let words          = [];
let currentWordIndex = 0;
let currentCharIndex = 0;
let totalTyped     = 0;
let totalErrors    = 0;
let correctWords   = 0;
let started        = false;
let finished       = false;
let timerInterval  = null;
let timeLeft       = 30;
let totalTime      = 30;
let wpmHistory     = new Array(20).fill(0);
let sparkBars      = [];

// ─── DOM ──────────────────────────────────────────────────────────────────────
const wordDisplay  = document.getElementById('word-display');
const inputField   = document.getElementById('input-field');
const timerEl      = document.getElementById('timer-display');
const liveWpm      = document.getElementById('live-wpm');
const liveAcc      = document.getElementById('live-acc');
const liveCorrect  = document.getElementById('live-correct');
const liveErrors   = document.getElementById('live-errors');
const progressFill = document.getElementById('progress-fill');
const clickHint    = document.getElementById('click-hint');
const typingArea   = document.getElementById('typing-area');
const sparklineEl  = document.getElementById('sparkline');
const overlay      = document.getElementById('results-overlay');
const cursorEl     = document.getElementById('typing-cursor');

// ─── Word generation ──────────────────────────────────────────────────────────
function generateWords(count = 80) {
  const arr = [];
  for (let i = 0; i < count; i++) {
    arr.push(WORD_POOL[Math.floor(Math.random() * WORD_POOL.length)]);
  }
  return arr;
}

// ─── Sparkline ────────────────────────────────────────────────────────────────
function buildSparkline() {
  sparklineEl.innerHTML = '';
  sparkBars = [];
  for (let i = 0; i < 20; i++) {
    const bar = document.createElement('div');
    bar.className = 'spark-bar';
    sparklineEl.appendChild(bar);
    sparkBars.push(bar);
  }
}

// ─── Render words ─────────────────────────────────────────────────────────────
function renderWords() {
  // Remove word spans but keep the cursor element
  Array.from(wordDisplay.children).forEach(el => {
    if (el.id !== 'typing-cursor') el.remove();
  });

  words.forEach((word, wi) => {
    const wSpan = document.createElement('span');
    wSpan.className = 'word';
    wSpan.dataset.index = wi;
    [...word].forEach((ch) => {
      const cSpan = document.createElement('span');
      cSpan.className = 'char';
      cSpan.textContent = ch;
      wSpan.appendChild(cSpan);
    });
    wordDisplay.appendChild(wSpan);
  });

  // Wait for layout before positioning cursor
  requestAnimationFrame(updateCursor);
}

// ─── Reset ────────────────────────────────────────────────────────────────────
function reset(newWords = false) {
  clearInterval(timerInterval);
  started          = false;
  finished         = false;
  currentWordIndex = 0;
  currentCharIndex = 0;
  totalTyped       = 0;
  totalErrors      = 0;
  correctWords     = 0;
  wpmHistory       = new Array(20).fill(0);

  if (newWords) words = generateWords(80);
  inputField.value          = '';
  timerEl.textContent       = totalTime + 's';
  timerEl.className         = 'timer-ring';
  progressFill.style.width  = '0%';
  liveWpm.textContent       = '0';
  liveAcc.textContent       = '—';
  liveCorrect.textContent   = '0';
  liveErrors.textContent    = '0';
  overlay.classList.remove('visible');
  clickHint.classList.remove('hidden');
  typingArea.classList.remove('active');
  buildSparkline();
  renderWords();
  scrollToCurrentWord();
}

// ─── DOM helpers ──────────────────────────────────────────────────────────────
function getWordEl(idx) {
  return wordDisplay.querySelector(`.word[data-index="${idx}"]`);
}

function getCharEl(wi, ci) {
  const w = getWordEl(wi);
  if (!w) return null;
  return w.querySelectorAll('.char')[ci] || null;
}

// ─── Cursor (standalone element — never touches char color) ───────────────────
function updateCursor() {
  const charEl  = getCharEl(currentWordIndex, currentCharIndex);
  const wordEl  = getWordEl(currentWordIndex);
  let targetEl  = charEl;

  // If past end of word, sit after the last char
  if (!targetEl && wordEl) {
    const chars = wordEl.querySelectorAll('.char');
    if (chars.length > 0) targetEl = chars[chars.length - 1];
  }
  if (!targetEl) return;

  const displayRect = wordDisplay.getBoundingClientRect();
  const targetRect  = targetEl.getBoundingClientRect();
  const scrollTop   = wordDisplay.scrollTop;

  const top  = targetRect.top  - displayRect.top  + scrollTop;
  const left = charEl
    ? targetRect.left  - displayRect.left          // before current char
    : targetRect.right - displayRect.left;         // after last char

  cursorEl.style.top    = top  + (targetRect.height * 0.1) + 'px';
  cursorEl.style.left   = left + 'px';
  cursorEl.style.height = (targetRect.height * 0.8) + 'px';
}

function scrollToCurrentWord() {
  const w = getWordEl(currentWordIndex);
  if (w) {
    const top = w.offsetTop;
    if (top > wordDisplay.offsetHeight * 0.5) {
      wordDisplay.scrollTop = top - wordDisplay.offsetHeight * 0.3;
    }
  }
}

// ─── Input handling ───────────────────────────────────────────────────────────
inputField.addEventListener('input', () => {
  if (finished) return;
  if (!started) startTest();

  const val = inputField.value;

  // Space = submit current word
  if (val.endsWith(' ')) {
    finalizeWord(val.trim());
    inputField.value = '';
    return;
  }

  updateCharColors(val);
  currentCharIndex = val.length;
  updateCursor();
  updateLiveStats();
});

inputField.addEventListener('keydown', (e) => {
  if (finished) return;

  // Backspace on empty input → go back to previous word
  if (e.key === 'Backspace' && inputField.value === '') {
    if (currentWordIndex > 0) {
      currentWordIndex--;
      inputField.value = '';
      currentCharIndex = 0;
      // Clear any coloring on the word we return to
      const prevWordEl = getWordEl(currentWordIndex);
      if (prevWordEl) {
        prevWordEl.querySelectorAll('.char').forEach(c => c.classList.remove('correct', 'wrong'));
      }
      updateCursor();
      scrollToCurrentWord();
      e.preventDefault();
    }
  }

  // Tab = instant restart
  if (e.key === 'Tab') {
    e.preventDefault();
    reset(false);
  }
});

// ─── Character coloring (live, while typing) ──────────────────────────────────
function updateCharColors(typed) {
  const w = getWordEl(currentWordIndex);
  if (!w) return;
  const chars  = w.querySelectorAll('.char');
  const target = words[currentWordIndex];

  chars.forEach((c, i) => {
    c.classList.remove('correct', 'wrong');
    if (i < typed.length) {
      c.classList.add(typed[i] === target[i] ? 'correct' : 'wrong');
    }
  });

  currentCharIndex = typed.length;
  updateCursor();
}

// ─── Finalize word (on space) ─────────────────────────────────────────────────
// FIX: each character position is counted ONCE.
// wrong char at position i  → +1 error
// char not reached          → +1 error
// extra char beyond length  → +1 error per extra char
// No position is ever double-counted.
function finalizeWord(typed) {
  const target = words[currentWordIndex];
  const w      = getWordEl(currentWordIndex);
  const chars  = w.querySelectorAll('.char');
  let wordErrors = 0;

  [...target].forEach((ch, i) => {
    const c = chars[i];
    c.classList.remove('correct', 'wrong');

    if (i < typed.length) {
      if (typed[i] === ch) {
        c.classList.add('correct');
      } else {
        c.classList.add('wrong');
        wordErrors++;               // 1 wrong char = exactly 1 error
      }
    } else {
      c.classList.add('wrong');
      wordErrors++;                 // 1 missing char = exactly 1 error
    }
  });

  // Extra characters typed beyond the word = 1 error each
  if (typed.length > target.length) {
    wordErrors += typed.length - target.length;
  }

  totalErrors += wordErrors;
  totalTyped  += typed.length + 1; // +1 for the space

  if (typed === target) {
    correctWords++;
    liveCorrect.textContent = correctWords;
  }

  liveErrors.textContent = totalErrors;
  currentWordIndex++;
  currentCharIndex = 0;
  updateCursor();
  scrollToCurrentWord();
  updateLiveStats();

  if (currentWordIndex >= words.length) endTest();
}

// ─── Timer ────────────────────────────────────────────────────────────────────
function startTest() {
  started  = true;
  timeLeft = totalTime;
  clickHint.classList.add('hidden');
  typingArea.classList.add('active');

  timerInterval = setInterval(() => {
    timeLeft--;
    timerEl.textContent      = timeLeft + 's';
    progressFill.style.width = ((totalTime - timeLeft) / totalTime * 100) + '%';

    if      (timeLeft <= 5)  timerEl.className = 'timer-ring critical';
    else if (timeLeft <= 10) timerEl.className = 'timer-ring urgent';

    updateSparkline();
    if (timeLeft <= 0) endTest();
  }, 1000);
}

function endTest() {
  clearInterval(timerInterval);
  finished = true;
  inputField.blur();

  const elapsed = totalTime - Math.max(timeLeft, 0);
  const wpm     = calcWPM(elapsed);
  const acc     = calcAcc();

  document.getElementById('result-wpm').textContent     = wpm;
  document.getElementById('result-acc').textContent     = acc + '%';
  document.getElementById('result-correct').textContent = correctWords;
  document.getElementById('result-errors').textContent  = totalErrors;
  overlay.classList.add('visible');
}

// ─── Stats ────────────────────────────────────────────────────────────────────
function calcWPM(elapsed) {
  if (elapsed <= 0) return 0;
  return Math.round((correctWords / elapsed) * 60);
}

function calcAcc() {
  if (totalTyped === 0) return 100;
  const correct = totalTyped - totalErrors;
  return Math.max(0, Math.round((correct / totalTyped) * 100));
}

function updateLiveStats() {
  const elapsed = totalTime - timeLeft;
  liveWpm.textContent = elapsed > 0 ? calcWPM(elapsed) : 0;
  liveAcc.textContent = calcAcc();
}

function updateSparkline() {
  const elapsed = totalTime - timeLeft;
  const wpm     = calcWPM(elapsed);
  wpmHistory.push(wpm);
  if (wpmHistory.length > 20) wpmHistory.shift();

  const maxWpm = Math.max(...wpmHistory, 1);
  wpmHistory.forEach((v, i) => {
    sparkBars[i].style.height = Math.max((v / maxWpm) * 100, 4) + '%';
    sparkBars[i].className    = 'spark-bar' + (i === wpmHistory.length - 1 ? ' active' : '');
  });
}

// ─── Focus ────────────────────────────────────────────────────────────────────
typingArea.addEventListener('click', () => inputField.focus());
document.addEventListener('keydown', (e) => {
  if (!finished && e.key !== 'Tab') inputField.focus();
});

// ─── Mode tabs ────────────────────────────────────────────────────────────────
document.querySelectorAll('.mode-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.mode-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    totalTime = parseInt(tab.dataset.mode);
    reset(false);
  });
});

// ─── Buttons ──────────────────────────────────────────────────────────────────
document.getElementById('restart-btn').addEventListener('click',  () => reset(false));
document.getElementById('new-words-btn').addEventListener('click', () => reset(true));
document.getElementById('result-retry').addEventListener('click', () => reset(false));
document.getElementById('result-new').addEventListener('click',   () => reset(true));

// ─── Boot ─────────────────────────────────────────────────────────────────────
words = generateWords(80);
buildSparkline();
renderWords();
timerEl.textContent = totalTime + 's';