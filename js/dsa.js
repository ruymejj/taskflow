/* Các cấu trúc dữ liệu và giải thuật của TaskFlow, tự cài đặt, không dùng thư viện. */

/** Stack (LIFO) – dùng cho Undo/Redo. push/pop/peek: O(1). */
class Stack {
  constructor(items = []) { this.items = [...items]; }
  get size() { return this.items.length; }
  isEmpty() { return this.items.length === 0; }
  push(x) { this.items.push(x); }
  pop() { return this.items.pop(); }
  peek() { return this.items[this.items.length - 1]; }
  clear() { this.items = []; }
  toArray() { return [...this.items]; } // từ đáy lên đỉnh
}

/** Danh sách liên kết đôi – mỗi cột trạng thái là một danh sách.
 *  Tìm theo id: O(n). Chèn/xóa khi đã có node: O(1), không phải dời phần tử. */
class LinkedList {
  constructor(values = []) {
    this.head = this.tail = null;
    this.size = 0;
    for (const v of values) this.insertBefore(v, null);
  }
  find(id) {
    let n = this.head;
    while (n && n.value.id !== id) n = n.next;
    return n;
  }
  /** Chèn value vào trước node; node = null nghĩa là chèn vào cuối. */
  insertBefore(value, node) {
    const prev = node ? node.prev : this.tail;
    const fresh = { value, prev, next: node };
    if (prev) prev.next = fresh; else this.head = fresh;
    if (node) node.prev = fresh; else this.tail = fresh;
    this.size++;
    return fresh;
  }
  remove(node) {
    if (node.prev) node.prev.next = node.next; else this.head = node.next;
    if (node.next) node.next.prev = node.prev; else this.tail = node.prev;
    this.size--;
    return node.value;
  }
  *[Symbol.iterator]() {
    for (let n = this.head; n; n = n.next) yield n.value;
  }
}

/** Binary Heap làm Priority Queue. higher(a, b) = true nếu a phải đứng trước b.
 *  Dựng heap: O(n). push/pop: O(log n). peek: O(1). */
class PriorityQueue {
  constructor(higher, items = []) {
    this.higher = higher;
    this.heap = [...items];
    for (let i = (this.heap.length >> 1) - 1; i >= 0; i--) this._down(i);
  }
  get size() { return this.heap.length; }
  peek() { return this.heap[0]; }
  push(x) {
    this.heap.push(x);
    this._up(this.heap.length - 1);
  }
  pop() {
    const top = this.heap[0];
    const last = this.heap.pop();
    if (this.heap.length) { this.heap[0] = last; this._down(0); }
    return top;
  }
  _swap(i, j) { [this.heap[i], this.heap[j]] = [this.heap[j], this.heap[i]]; }
  _up(i) {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.higher(this.heap[i], this.heap[p])) break;
      this._swap(i, p);
      i = p;
    }
  }
  _down(i) {
    for (;;) {
      let best = i;
      for (const c of [2 * i + 1, 2 * i + 2])
        if (c < this.heap.length && this.higher(this.heap[c], this.heap[best])) best = c;
      if (best === i) return;
      this._swap(i, best);
      i = best;
    }
  }
}

/** Merge Sort – ổn định, O(n log n). Trả về mảng mới. */
function mergeSort(items, compare) {
  if (items.length < 2) return [...items];
  const mid = items.length >> 1;
  const a = mergeSort(items.slice(0, mid), compare);
  const b = mergeSort(items.slice(mid), compare);
  const out = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length)
    out.push(compare(a[i], b[j]) <= 0 ? a[i++] : b[j++]); // <= giữ tính ổn định
  while (i < a.length) out.push(a[i++]);
  while (j < b.length) out.push(b[j++]);
  return out;
}
