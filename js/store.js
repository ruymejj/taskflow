/* Trạng thái ứng dụng: ba danh sách liên kết + hai stack Undo/Redo. Không đụng tới giao diện. */
const STATUSES = ['todo', 'doing', 'done'];

/** Số ngày từ hôm nay tới hạn (âm = quá hạn, null = không có hạn). */
function daysLeft(due, now = new Date()) {
  if (!due) return null;
  const [y, m, d] = due.split('-').map(Number);
  // Dùng UTC để chênh lệch luôn chia hết cho 24 giờ
  return (Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5;
}

/** Điểm đề xuất = mức ưu tiên (10/20/30) + độ gấp của hạn (0–40) + 5 nếu đang làm dở. */
function scoreOf(task, status, now) {
  const d = daysLeft(task.due, now);
  const urgency = d === null ? 0 : d < 0 ? 40 : d === 0 ? 30 : d === 1 ? 25 : d <= 3 ? 15 : d <= 7 ? 8 : 0;
  return task.priority * 10 + urgency + (status === 'doing' ? 5 : 0);
}

const dueKey = t => t.due || '9999-12-31';
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const COMPARE = {
  due: (a, b) => byText(dueKey(a), dueKey(b)) || b.priority - a.priority,
  priority: (a, b) => b.priority - a.priority || byText(dueKey(a), dueKey(b)),
};

class TaskStore {
  constructor(data = {}) {
    this.load(data.lists || {});
    this.undoStack = new Stack(data.undo);
    this.redoStack = new Stack(data.redo);
  }
  load(lists) {
    this.lists = {};
    for (const s of STATUSES) this.lists[s] = new LinkedList((lists[s] || []).map(t => ({ ...t })));
  }
  snapshot() {
    return Object.fromEntries(STATUSES.map(s => [s, [...this.lists[s]].map(t => ({ ...t }))]));
  }
  toJSON() {
    return { lists: this.snapshot(), undo: this.undoStack.toArray().slice(-50), redo: this.redoStack.toArray().slice(-50) };
  }
  locate(id) {
    for (const status of STATUSES) {
      const node = this.lists[status].find(id);
      if (node) return { status, node };
    }
    return null;
  }

  /* ---- Thao tác của người dùng: mỗi thao tác là một "lệnh" có thể đảo ngược ---- */
  add(task, status) {
    this._do({ type: 'add', task, status, nextId: this.lists[status].head?.value.id ?? null });
  }
  remove(id) {
    const { status, node } = this.locate(id);
    this._do({ type: 'remove', task: { ...node.value }, status, nextId: node.next?.value.id ?? null });
  }
  update(id, after) {
    const { node } = this.locate(id);
    const before = Object.fromEntries(Object.keys(after).map(k => [k, node.value[k]]));
    if (Object.keys(after).every(k => after[k] === before[k])) return false;
    this._do({ type: 'update', id, title: node.value.title, before, after });
    return true;
  }
  move(id, status, nextId) {
    const { status: old, node } = this.locate(id);
    const oldNext = node.next?.value.id ?? null;
    if (status === old && (nextId === oldNext || nextId === id)) return false;
    this._do({ type: 'move', id, title: node.value.title, from: { status: old, nextId: oldNext }, to: { status, nextId } });
    return true;
  }
  sort(key) {
    const before = {}, after = {};
    for (const s of STATUSES) {
      const items = [...this.lists[s]];
      before[s] = items.map(t => t.id);
      after[s] = mergeSort(items, COMPARE[key]).map(t => t.id);
    }
    if (JSON.stringify(before) === JSON.stringify(after)) return false;
    this._do({ type: 'order', key, before, after });
    return true;
  }
  replaceAll(lists, label) {
    this._do({ type: 'replace', label, before: this.snapshot(), after: lists });
  }

  /* ---- Undo / Redo bằng hai stack ---- */
  _do(cmd) {
    this._apply(cmd);
    this.undoStack.push(cmd);
    this.redoStack.clear(); // thao tác mới làm nhánh redo cũ hết hiệu lực
  }
  undo() {
    if (this.undoStack.isEmpty()) return null;
    const cmd = this.undoStack.pop();
    this._apply(TaskStore.invert(cmd));
    this.redoStack.push(cmd);
    return cmd;
  }
  redo() {
    if (this.redoStack.isEmpty()) return null;
    const cmd = this.redoStack.pop();
    this._apply(cmd);
    this.undoStack.push(cmd);
    return cmd;
  }
  static invert(cmd) {
    switch (cmd.type) {
      case 'add': return { ...cmd, type: 'remove' };
      case 'remove': return { ...cmd, type: 'add' };
      case 'move': return { ...cmd, from: cmd.to, to: cmd.from };
      default: return { ...cmd, before: cmd.after, after: cmd.before };
    }
  }
  _insert(task, status, nextId) {
    const list = this.lists[status];
    list.insertBefore(task, nextId === null ? null : list.find(nextId));
  }
  _apply(cmd) {
    switch (cmd.type) {
      case 'add': this._insert({ ...cmd.task }, cmd.status, cmd.nextId); break;
      case 'remove': {
        const { status, node } = this.locate(cmd.task.id);
        this.lists[status].remove(node);
        break;
      }
      case 'update': Object.assign(this.locate(cmd.id).node.value, cmd.after); break;
      case 'move': {
        const { status, node } = this.locate(cmd.id);
        this._insert(this.lists[status].remove(node), cmd.to.status, cmd.to.nextId);
        break;
      }
      case 'order':
        for (const s of STATUSES) {
          const byId = new Map([...this.lists[s]].map(t => [t.id, t]));
          this.lists[s] = new LinkedList(cmd.after[s].map(id => byId.get(id)));
        }
        break;
      case 'replace': this.load(cmd.after); break;
    }
  }

  /** Priority queue của các việc chưa xong. Dựng lại mỗi lần vì điểm phụ thuộc ngày hiện tại. */
  queue(now) {
    const items = [];
    for (const status of ['todo', 'doing'])
      for (const task of this.lists[status]) items.push({ task, status, score: scoreOf(task, status, now) });
    return new PriorityQueue(
      (a, b) => (b.score - a.score || byText(dueKey(a.task), dueKey(b.task)) || byText(a.task.id, b.task.id)) < 0, items);
  }
}
