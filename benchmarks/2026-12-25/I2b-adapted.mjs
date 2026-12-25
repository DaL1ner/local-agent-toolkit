function topoOrder(nodes, edges) {
  const adjacency = new Map();
  const indegree = new Map();

  for (const node of nodes) {
    adjacency.set(node, new Set());
    indegree.set(node, 0);
  }

  for (const [prerequisite, dependent] of edges) {
    const neighbors = adjacency.get(prerequisite);
    if (!neighbors || neighbors.has(dependent)) continue;

    neighbors.add(dependent);
    indegree.set(dependent, indegree.get(dependent) + 1);
  }

  const queue = [];
  for (const node of nodes) {
    if (indegree.get(node) === 0) {
      queue.push(node);
    }
  }

  const result = [];

  while (queue.length > 0) {
    queue.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const node = queue.shift();
    result.push(node);

    for (const neighbor of adjacency.get(node)) {
      const nextIndegree = indegree.get(neighbor) - 1;
      indegree.set(neighbor, nextIndegree);

      if (nextIndegree === 0) {
        queue.push(neighbor);
      }
    }
  }

  return result.length === nodes.length ? result : null;
}

export { topoOrder };
