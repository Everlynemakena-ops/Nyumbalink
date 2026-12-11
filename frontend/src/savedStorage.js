const KEY = "nestfinder_saved_ids";

export function getSavedIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(parsed) ? parsed.map(Number) : [];
  } catch {
    return [];
  }
}

export function isSaved(id) {
  return getSavedIds().includes(Number(id));
}

export function toggleSaved(id) {
  const targetId = Number(id);
  const ids = getSavedIds();
  const next = ids.includes(targetId)
    ? ids.filter((x) => x !== targetId)
    : [...ids, targetId];
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}