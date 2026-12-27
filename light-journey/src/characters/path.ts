import type { Edge } from '../levels/types.ts';

export function neighbour(from: string, [a, b]: Edge): string | undefined {
  return a === from ? b : b === from ? a : undefined;
}

export function findPath(from: string, to: string, edges: readonly Edge[]): string[] | null {
  const queue = [[from]];
  const seen = new Set([from]);
  for (const path of queue) {
    const node = path[path.length - 1];
    if (node === to) return path;
    for (const edge of edges) {
      const next = neighbour(node, edge);
      if (next && !seen.has(next)) {
        seen.add(next);
        queue.push([...path, next]);
      }
    }
  }
  return null;
}
