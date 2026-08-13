export function scheduleTask(task: () => void, delay = 0): () => void {
  const timer = window.setTimeout(task, delay);
  return () => window.clearTimeout(timer);
}
