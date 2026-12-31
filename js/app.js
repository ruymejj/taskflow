/* Giao diện: vẽ lại từ store sau mỗi thao tác. Dữ liệu người dùng luôn đi qua textContent, không ghép HTML. */
{
const KEY = 'taskflow.v1';
const NAMES = { todo: 'Cần làm', doing: 'Đang làm', done: 'Đã xong' };
const PRIO = { 1: 'Ưu tiên thấp', 2: 'Ưu tiên vừa', 3: 'Ưu tiên cao' };
const $ = id => document.getElementById(id);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** Tạo phần tử: el('p', {className:'x'}, 'chữ', nútCon) */
function el(tag, props, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(k => k != null));
  return e;
}
const btn = (text, onclick, props) => el('button', { type: 'button', onclick, ...props }, text);

function dateIn(days) {
  const d = new Date(); d.setDate(d.getDate() + days);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
}
function sample() {
  const t = (title, priority, days, note = '') => ({ id: newId(), title, note, priority, due: days === null ? '' : dateIn(days) });
  return {
    todo: [
      t('Ôn tập cây nhị phân tìm kiếm', 2, 5),
      t('Nộp bài tập heap', 3, 1, 'Kèm phần phân tích độ phức tạp'),
      t('Trả sách thư viện', 1, 0),
      t('Tìm đề tài đồ án cuối kỳ', 2, 12),
    ],
    doing: [t('Làm slide thuyết trình nhóm', 3, 3, 'Còn phần demo'), t('Đọc chương đồ thị', 1, null)],
    done: [t('Cài đặt danh sách liên kết', 2, -2)],
  };
}
function open() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved) return new TaskStore(saved);
  } catch { /* dữ liệu hỏng hoặc bị chặn: dùng dữ liệu mẫu */ }
  return new TaskStore({ lists: sample() });
}
const store = open();
let editing = null; // {id} khi sửa, {status} khi thêm

/* ---------- Chữ mô tả ---------- */
function dueText(due) {
  const d = daysLeft(due);
  if (d === null) return 'Không có hạn';
  if (d < 0) return `Quá hạn ${-d} ngày`;
  if (d === 0) return 'Hạn hôm nay';
  if (d === 1) return 'Hạn ngày mai';
  const [y, m, day] = due.split('-');
  return d <= 7 ? `Còn ${d} ngày` : `Hạn ${+day}/${+m}/${y}`;
}
const reason = x => `${PRIO[x.task.priority]}, ${dueText(x.task.due).toLowerCase()}${x.status === 'doing' ? ', đang làm dở' : ''}`;
function describe(c) {
  switch (c.type) {
    case 'add': return `Thêm “${c.task.title}”`;
    case 'remove': return `Xóa “${c.task.title}”`;
    case 'update': return `Sửa “${c.title}”`;
    case 'move': return c.from.status === c.to.status ? `Đổi thứ tự “${c.title}”` : `Chuyển “${c.title}” sang ${NAMES[c.to.status]}`;
    case 'order': return c.key === 'due' ? 'Sắp theo hạn' : 'Sắp theo ưu tiên';
    default: return c.label;
  }
}

/* ---------- Vẽ ---------- */
function render() {
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* chế độ riêng tư: vẫn dùng được, chỉ không lưu */ }
  $('undo').disabled = store.undoStack.isEmpty();
  $('redo').disabled = store.redoStack.isEmpty();
  $('undo').title = store.undoStack.isEmpty() ? '' : describe(store.undoStack.peek());
  $('redo').title = store.redoStack.isEmpty() ? '' : describe(store.redoStack.peek());
  const queue = store.queue();
  drawHeap(queue.heap);
  drawSuggest(queue); // lấy phần tử ra khỏi queue nên phải vẽ heap trước
  drawBoard();
  drawStacks();
  drawChains();
}

function drawSuggest(queue) {
  const box = $('suggest');
  const top = queue.pop();
  if (!top) {
    box.replaceChildren(el('div', {}, el('p', {}, 'Nên làm trước'), el('h2', {}, 'Không còn việc nào đang chờ'),
      el('div', { className: 'row' }, btn('Thêm việc mới', () => openForm({ status: 'todo' }), { className: 'primary' }))));
    return;
  }
  const main = el('div', {}, el('p', {}, 'Nên làm trước'), el('h2', {}, top.task.title), el('p', {}, `${reason(top)} (${top.score} điểm)`),
    el('div', { className: 'row' },
      btn('Đánh dấu đã xong', () => moveTo(top.task.id, 'done'), { className: 'primary' }),
      top.status === 'todo' ? btn('Bắt đầu làm', () => moveTo(top.task.id, 'doing'), { className: 'ghost' }) : null));
  const next = [];
  while (next.length < 3 && queue.size) next.push(queue.pop());
  box.replaceChildren(main, ...(next.length ? [el('div', {}, el('p', {}, 'Tiếp theo'),
    el('ol', {}, ...next.map(x => el('li', {}, x.task.title, el('span', {}, `${reason(x)} (${x.score} điểm)`)))))] : []));
}

function drawBoard() {
  const q = $('search').value.trim().toLocaleLowerCase('vi');
  $('board').replaceChildren(...STATUSES.map(s => {
    const all = [...store.lists[s]];
    const shown = all.filter(t => `${t.title} ${t.note}`.toLocaleLowerCase('vi').includes(q));
    const list = el('div', { className: 'list' }, ...shown.map(t => card(t, s)));
    if (!shown.length) list.append(el('p', { className: 'empty' }, all.length ? 'Không có việc nào khớp từ khóa.' : 'Chưa có việc nào. Kéo thẻ vào đây hoặc bấm Thêm.'));
    const col = el('section', { className: 'col' },
      el('header', {}, el('h2', {}, NAMES[s], el('span', {}, all.length)),
        btn('+ Thêm', () => openForm({ status: s }), { ariaLabel: `Thêm việc vào cột ${NAMES[s]}` })), list);
    col.dataset.status = s;
    return col;
  }));
}

function card(t, s) {
  const i = STATUSES.indexOf(s), d = daysLeft(t.due);
  const step = (dir, sign) => {
    const to = STATUSES[i + dir];
    return btn(sign, () => moveTo(t.id, to), to
      ? { ariaLabel: `Chuyển “${t.title}” sang ${NAMES[to]}`, title: `Chuyển sang ${NAMES[to]}` }
      : { disabled: true, ariaLabel: 'Không còn cột phía này' });
  };
  const c = el('article', { className: `card ${s}` },
    el('h3', {}, t.title),
    t.note ? el('p', { className: 'note' }, t.note) : null,
    el('div', { className: 'meta' }, el('span', { className: `p${t.priority}` }, PRIO[t.priority]),
      el('span', { className: s !== 'done' && d !== null && d <= 0 ? 'late' : '' }, s === 'done' && d < 0 ? `Hạn ${t.due.split('-').reverse().map(Number).join('/')}` : dueText(t.due))),
    el('div', { className: 'acts' }, step(-1, '←'), step(1, '→'),
      btn('Sửa', () => openForm({ id: t.id }), { className: 'txt', ariaLabel: `Sửa “${t.title}”` }),
      btn('Xóa', () => { store.remove(t.id); done(); }, { className: 'txt', ariaLabel: `Xóa “${t.title}”` }),
      btn('⠿', null, { className: 'grip', tabIndex: -1, title: 'Kéo để di chuyển', ariaLabel: 'Kéo để di chuyển' })));
  c.dataset.id = t.id;
  return c;
}

function drawHeap(heap) {
  const box = $('heap'), W = box.clientWidth, max = W < 560 ? 7 : 15;
  const shown = heap.slice(0, max);
  if (!shown.length) { box.replaceChildren(el('p', { className: 'empty' }, 'Heap đang rỗng.')); return; }
  const levels = Math.floor(Math.log2(shown.length)) + 1, ROW = 88;
  const svg = (tag, attrs, text) => {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  };
  const root = svg('svg', { viewBox: `0 0 ${W} ${levels * ROW}`, height: levels * ROW, role: 'img', 'aria-label': `Heap có ${heap.length} việc, gốc là ${heap[0].task.title}` });
  const at = i => { const l = Math.floor(Math.log2(i + 1)), n = 2 ** l; return { x: (i + 1 - n + .5) * W / n, y: l * ROW + 24, w: W / n }; };
  shown.forEach((_, i) => {
    if (!i) return;
    const a = at(i), p = at((i - 1) >> 1);
    root.append(svg('line', { x1: p.x, y1: p.y, x2: a.x, y2: a.y, stroke: '#00463c', 'stroke-width': 1.5 }));
  });
  shown.forEach((x, i) => {
    const { x: cx, y, w } = at(i), chars = Math.min(26, Math.floor((w - 8) / 7.4)), name = x.task.title;
    const label = name.length > chars ? name.slice(0, chars - 1).trimEnd() + '…' : name;
    const g = svg('g', {});
    const lw = Math.min(w, label.length * 7.4 + 8);
    g.append(svg('title', {}, `${name}: ${x.score} điểm`),
      svg('circle', { cx, cy: y, r: 20, fill: i ? '#fff' : '#00463c', stroke: '#00463c', 'stroke-width': 1.5 }),
      svg('text', { x: cx, y: y + 5, style: i ? '' : 'fill:#fff' }, x.score),
      svg('rect', { x: cx - lw / 2, y: y + 23, width: lw, height: 18, fill: '#e6f5c8' }),
      svg('text', { x: cx, y: y + 37, class: 't' }, label));
    root.append(g);
  });
  box.replaceChildren(root, ...(heap.length > max ? [el('p', { className: 'small' }, `Và ${heap.length - max} việc nữa ở các tầng dưới.`)] : []));
}

function drawStacks() {
  $('stacks').replaceChildren(...[['Undo', store.undoStack], ['Redo', store.redoStack]].map(([name, st]) => {
    const top = st.toArray().reverse(), view = top.slice(0, 5);
    return el('div', {}, el('b', {}, `${name} (${st.size})`), el('ol', {},
      ...view.map((c, i) => el('li', { className: i ? '' : 'peak', title: describe(c) }, describe(c))),
      top.length > 5 ? el('li', { className: 'more' }, `và ${top.length - 5} thao tác nữa`) : null));
  }));
}

function drawChains() {
  $('chains').replaceChildren(...STATUSES.map(s => {
    const row = el('div', { className: 'chain', tabIndex: 0 }, el('b', {}, NAMES[s]), 'null');
    for (const t of store.lists[s]) row.append('⇄', el('span', { title: t.title }, t.title));
    row.append('⇄', 'null');
    return row;
  }));
}

/* ---------- Thao tác ---------- */
let timer;
function toast(text, action, run) {
  $('toast').replaceChildren(el('span', {}, text), btn(action, run));
  $('toast').className = 'on';
  clearTimeout(timer);
  timer = setTimeout(() => { $('toast').className = ''; }, 6000);
}
function done() { render(); toast(describe(store.undoStack.peek()), 'Hoàn tác', undo); }
function undo() { const c = store.undo(); if (c) { render(); toast(`Đã hoàn tác: ${describe(c)}`, 'Khôi phục', redo); } }
function redo() { const c = store.redo(); if (c) { render(); toast(`Đã khôi phục: ${describe(c)}`, 'Hoàn tác', undo); } }
function moveTo(id, status) {
  if (store.move(id, status, store.lists[status].head?.value.id ?? null)) done();
}

function openForm(target) {
  editing = target;
  const t = target.id ? store.locate(target.id).node.value : { title: '', note: '', priority: 2, due: '' };
  $('dlgTitle').textContent = target.id ? 'Sửa công việc' : `Thêm vào ${NAMES[target.status]}`;
  $('fTitle').value = t.title; $('fNote').value = t.note; $('fDue').value = t.due; $('p' + t.priority).checked = true;
  $('fTitle').setCustomValidity('');
  $('dialog').showModal();
  $('fTitle').focus();
}
$('fTitle').oninput = () => $('fTitle').setCustomValidity('');
$('form').onsubmit = e => {
  const title = $('fTitle').value.trim();
  if (!title) {
    e.preventDefault();
    $('fTitle').setCustomValidity('Hãy nhập tên công việc.');
    $('fTitle').reportValidity();
    return;
  }
  const data = { title, note: $('fNote').value.trim(), priority: +$('form').elements.prio.value, due: $('fDue').value };
  if (editing.id) { if (store.update(editing.id, data)) done(); }
  else { $('search').value = ''; store.add({ id: newId(), ...data }, editing.status); done(); }
};
$('cancel').onclick = () => $('dialog').close();
$('new').onclick = () => openForm({ status: 'todo' });
$('undo').onclick = undo;
$('redo').onclick = redo;
$('search').oninput = drawBoard;
$('reset').onclick = () => { store.replaceAll(sample(), 'Nạp dữ liệu mẫu'); done(); };
$('clear').onclick = () => {
  if (STATUSES.some(s => store.lists[s].size)) { store.replaceAll({ todo: [], doing: [], done: [] }, 'Xóa hết'); done(); }
};
document.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => {
  if (store.sort(b.dataset.sort)) done(); else toast('Các cột đã đúng thứ tự này rồi.', 'Đóng', () => { $('toast').className = ''; });
});
addEventListener('keydown', e => {
  if (e.key === 'Escape' && drag) return endDrag(false);
  if (!(e.ctrlKey || e.metaKey) || $('dialog').open || e.target.matches('input,textarea')) return;
  const k = e.key.toLowerCase();
  if (k === 'z' || k === 'y') { e.preventDefault(); k === 'y' || e.shiftKey ? redo() : undo(); }
});

/* ---------- Kéo thả bằng Pointer Events (chuột, bút và cảm ứng dùng chung) ---------- */
let drag = null;
const slot = el('div', { className: 'slot' });
$('board').addEventListener('pointerdown', e => {
  const c = e.target.closest('.card'), grip = e.target.closest('.grip');
  if (!c || drag || e.button !== 0 || (!grip && (e.pointerType === 'touch' || e.target.closest('button')))) return;
  const r = c.getBoundingClientRect();
  drag = { c, id: c.dataset.id, pid: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, fly: null, to: null };
});
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.pid) return;
  drag.x = e.clientX; drag.y = e.clientY;
  if (!drag.fly) {
    if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < 6) return;
    drag.fly = drag.c.cloneNode(true);
    drag.fly.classList.add('fly');
    drag.fly.style.width = drag.w + 'px';
    document.body.append(drag.fly);
    drag.c.classList.add('lift');
    document.body.classList.add('dragging');
    getSelection().removeAllRanges();
    requestAnimationFrame(autoScroll);
  }
  aim();
});
function aim() {
  drag.fly.style.left = drag.x - drag.dx + 'px';
  drag.fly.style.top = drag.y - drag.dy + 'px';
  const col = document.elementFromPoint(drag.x, drag.y)?.closest('.col');
  document.querySelectorAll('.col').forEach(c => c.classList.toggle('over', c === col));
  if (!col) { slot.remove(); drag.to = null; return; }
  const next = [...col.querySelectorAll('.card')].find(c => {
    const r = c.getBoundingClientRect();
    return c !== drag.c && drag.y < r.top + r.height / 2;
  }) || null;
  col.querySelector('.list').insertBefore(slot, next);
  drag.to = { status: col.dataset.status, nextId: next?.dataset.id ?? null };
}
function autoScroll() {
  if (!drag?.fly) return;
  const edge = 70, v = drag.y < edge ? drag.y - edge : drag.y > innerHeight - edge ? drag.y - innerHeight + edge : 0;
  if (v) { scrollBy(0, v / 5); aim(); }
  requestAnimationFrame(autoScroll);
}
function endDrag(commit) {
  const { fly, c, id, to } = drag;
  drag = null;
  if (!fly) return;
  fly.remove(); slot.remove();
  c.classList.remove('lift');
  document.body.classList.remove('dragging');
  document.querySelectorAll('.over').forEach(x => x.classList.remove('over'));
  if (commit && to && store.move(id, to.status, to.nextId)) done();
}
addEventListener('pointerup', e => { if (e.pointerId === drag?.pid) endDrag(true); });
addEventListener('pointercancel', e => { if (e.pointerId === drag?.pid) endDrag(false); });

/* Mở tab qua đêm thì tính lại hạn; đổi cỡ màn hình thì vẽ lại heap */
document.addEventListener('visibilitychange', () => { if (!document.hidden && !drag) render(); });
addEventListener('resize', () => drawHeap(store.queue().heap));
render();
}
