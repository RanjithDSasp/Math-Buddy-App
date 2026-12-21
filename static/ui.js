// Presentation and form handling. The API connection lives in script.js.
const el = id => document.getElementById(id);
const pages = {
  "tutor": [
    "Get Math Help",
    "Math Maverick",
    "Stuck? Let's find your next move!",
    "Math Maverick",
    "Bring a math problem. I’ll give you hints, and you’ll find the answer.",
    [
      "A triangle has angles of 45° and 65°. Help me find the third angle.",
      "How do I tell ASA from AAS?"
    ]
  ],
  "journal": [
    "Save Your Notes",
    "My Case Files",
    "Every lesson leaves a clue. Save yours here!",
    "My Case Files"
  ],
  "ask-journal": [
    "Search Your Notes",
    "Note Detective",
    "Lost a formula? Let's crack the case!",
    "Note Detective",
    "Give me a clue! What topic should I look up in the shared notes?",
    [
      "Explain ASA, AAS, SSS and SAS.",
      "What is the sum of the interior angles of a triangle?"
    ]
  ]
};
const fresh = () => ({id:crypto.randomUUID(), messages:[], draft:'', busy:false});
const chats = {tutor:fresh(), 'ask-journal':fresh()};
let view = 'home';
const box = el('send').querySelector('textarea');
const tabs = document.querySelectorAll('[data-tab]');

function bubble(text, type='') {
  const node = document.createElement('div');
  node.className = 'bubble ' + type;
  // Treat all messages as text. Support only basic bold formatting.
  text.split(/(\*\*[^*]+\*\*)/g).forEach(part => {
    if (part.startsWith('**') && part.endsWith('**') && part.length>4) {
      const b = document.createElement('b');
      b.textContent = part.slice(2,-2);
      node.append(b);
    } else node.append(part);
  });
  el('messages').append(node);
}
function render() {
  const page = pages[view];
  tabs.forEach(t => t.setAttribute('aria-pressed', String(t.dataset.tab === view)));
  const home = view === 'home';
  document.body.classList.toggle('landing', home);
  el('home').hidden = !home;
  el('banner').hidden = home;
  if (home) {
    el('entry').hidden = el('chat').hidden = true;
    return;
  }
  ['tag','title','intro'].forEach((key,i) => el(key).textContent = page[i]);
  el('entry').hidden = view !== 'journal';
  el('chat').hidden = view === 'journal';
  if (view === 'journal') return;
  const state = chats[view];
  el('chatTitle').textContent = page[3];
  box.placeholder = view === 'tutor' ? 'What math problem are you working on?' : 'What would you like to find in your notes?';
  el('messages').replaceChildren();
  bubble(page[4]);
  state.messages.forEach(m => bubble(...m));
  if (state.busy) bubble(view === 'tutor' ? 'Thinking…' : 'Checking the notes…');
  el('ideas').replaceChildren();
  if (!state.messages.length) page[5].forEach(text => {
    const button = document.createElement('button');
    button.textContent = text;
    button.onclick = () => { box.value = state.draft = text; box.focus(); };
    el('ideas').append(button);
  });
  box.value = state.draft;
  el('send').querySelector('button').disabled = state.busy;
  el('messages').scrollTop = el('messages').scrollHeight;
}
tabs.forEach(t => t.onclick = () => { view = t.dataset.tab; render(); window.scrollTo(0,0); });
el('reset').onclick = () => { chats[view] = fresh(); render(); box.focus(); };
box.oninput = () => chats[view].draft = box.value;
box.onkeydown = event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    el('send').requestSubmit();
  }
};
el('send').onsubmit = async event => {
  event.preventDefault();
  const route = view, state = chats[route], message = box.value.trim();
  if (!message || state.busy) return;
  state.messages.push([message,'mine']);
  state.draft = '';
  state.busy = true;
  render();
  try {
    const data = await postAPI(route, {message, session_id:state.id});
    if (!data.answer) throw Error('No answer received.');
    state.messages.push([data.answer]);
  } catch (error) {
    state.messages.push([error.message,'error']);
    if (!state.draft) state.draft = message;
  } finally {
    state.busy = false;
    if (view === route) render();
  }
};
el('entry').onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const payload = Object.fromEntries(new FormData(form));
  payload.grade = Number(payload.grade);
  const controls = form.querySelectorAll('input,select,textarea,button');
  controls.forEach(c => c.disabled = true);
  el('status').textContent = 'Saving…';
  try {
    const data = await postAPI('journal', payload);
    if (!data.success || !data.journal_id) throw Error('Save unconfirmed.');
    form.reset();
    el('status').textContent = 'Case filed! ' + data.journal_id + '. Try Note Detective.';
  } catch (error) {
    el('status').textContent = error.message + ' Check My Case Files before retrying.';
  } finally { controls.forEach(c => c.disabled = false); }
};
render();

// Pointer effects are decorative. Touch controls work without hover.
{
  const motion = document.getElementById('motion');
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  const mouse = matchMedia('(hover: hover) and (pointer: fine)');
  const targets = document.querySelectorAll('.poster, .tile, #banner');
  let reduce = false;
  try { reduce = localStorage.getItem('buddyStill') === 'yes'; } catch {}
  function clearTilt(node) {
    node.style.removeProperty('--rx');
    node.style.removeProperty('--ry');
  }
  function syncMotion() {
    const still = system.matches || reduce;
    document.body.classList.toggle('still', still);
    motion.setAttribute('aria-pressed', String(still));
    motion.textContent = system.matches ? 'Reduced motion (device setting)' : 'Reduce motion' + (still ? ' ✓' : '');
    motion.disabled = system.matches;
    targets.forEach(clearTilt);
  }
  motion.onclick = () => {
    reduce = !reduce;
    try { localStorage.setItem('buddyStill', reduce ? 'yes' : 'no'); } catch {}
    syncMotion();
  };
  system.addEventListener('change', syncMotion);
  mouse.addEventListener('change', syncMotion);
  syncMotion();
  for (const node of targets) {
    const amount = node.id === 'banner' ? 13 : node.classList.contains('tile') ? 4 : 1.5;
    node.addEventListener('pointermove', event => {
      if (reduce || system.matches || !mouse.matches || event.pointerType !== 'mouse') return;
      const box = node.getBoundingClientRect();
      const angle = ratio => (amount * Math.max(-1, Math.min(1, ratio * 2 - 1))).toFixed(2) + 'deg';
      node.style.setProperty('--ry', angle((event.clientX - box.left) / box.width));
      node.style.setProperty('--rx', angle(1 - (event.clientY - box.top) / box.height));
    });
    for (const name of ['pointerleave','pointercancel','click']) node.addEventListener(name, () => clearTilt(node));
  }
}
