// Fixed-size pool: create everything up front, never allocate during play.
export class ObjectPool {
  constructor(create, size) {
    this.free = [];
    for (let i = 0; i < size; i++) this.free.push(create());
  }
  acquire() { return this.free.pop() || null; }
  release(obj) { this.free.push(obj); }
}
