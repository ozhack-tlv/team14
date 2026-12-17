// A "block" = lessons of ONE weekday that run in the same period and share at least one class.
// They are parallel groups of the same students (majors, ability levels, split classes,
// cross-class groups). A block can only move as a whole: students can't be split across periods.
export function buildBlocks(lessons: { id: string; classIds: string[]; period: number }[]) {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    while (parent.get(x) !== x) {
      parent.set(x, parent.get(parent.get(x)!)!);
      x = parent.get(x)!;
    }
    return x;
  };
  for (const l of lessons) parent.set(l.id, l.id);
  const seen = new Map<string, string>();
  for (const l of lessons)
    for (const c of l.classIds) {
      const key = `${l.period}:${c}`;
      const other = seen.get(key);
      if (other) parent.set(find(l.id), find(other));
      else seen.set(key, l.id);
    }
  const ids = new Map<string, number>();
  const blockOf = new Map<string, number>();
  const members = new Map<number, string[]>();
  for (const l of lessons) {
    const root = find(l.id);
    if (!ids.has(root)) ids.set(root, ids.size);
    const b = ids.get(root)!;
    blockOf.set(l.id, b);
    (members.get(b) ?? members.set(b, []).get(b)!).push(l.id);
  }
  return { blockOf, members };
}
