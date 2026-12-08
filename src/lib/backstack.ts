/**
 * Sheets register their close handler here while they are open, so the Android
 * hardware back button can close the top-most sheet before it reaches the app.
 */

type CloseHandler = () => void;

const stack: CloseHandler[] = [];

/** Registers a close handler; returns the matching unregister function. */
export function pushBackHandler(close: CloseHandler): () => void {
  stack.push(close);
  let removed = false;
  return () => {
    if (removed) return;
    removed = true;
    const index = stack.lastIndexOf(close);
    if (index >= 0) stack.splice(index, 1);
  };
}

/** Closes the top-most open sheet. Returns false when there was nothing to close. */
export function closeTopSheet(): boolean {
  const close = stack[stack.length - 1];
  if (!close) return false;
  close();
  return true;
}
