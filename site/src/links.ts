/** Where a part of the old single page lives now, or null when it is still here. */
export function newHome(hash: string): string | null {
  const id = hash.slice(1);
  if (id === 'map' || id === 'whales' || id === 'research') return `${id}.html`;
  return id === 'sources' || /^(fact|source)-[a-z0-9-]+$/.test(id) ? `research.html#${id}` : null;
}
