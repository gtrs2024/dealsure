/** How long an open page waits between two checks. */
const every = 3_000;
/** The longest wait while the server can't be reached. */
const longest = 60_000;
/**
 * After this long without a touch, the page stops asking until someone is back.
 * Otherwise one forgotten tab would keep the database awake all month and use up its free hours.
 */
const idleAfter = 10 * 60_000;

const touches = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll'];

/** Runs `check` every few seconds while someone is looking at the page, and right away when they come back. Returns a way to stop. */
export function keepChecking(check: () => Promise<unknown>, page: EventTarget & { visibilityState: string } = document) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let wait = every;
  let touchedAt = Date.now();
  let isChecking = false;
  let isStopped = false;

  const isWatched = () => page.visibilityState === 'visible' && Date.now() - touchedAt < idleAfter;

  const run = async () => {
    clearTimeout(timer);
    if (isChecking) return;
    isChecking = true;
    try {
      await check();
      wait = every;
    } catch {
      wait = Math.min(wait * 2, longest);
    }
    isChecking = false;
    plan();
  };
  const plan = () => {
    clearTimeout(timer);
    if (!isStopped && isWatched()) timer = setTimeout(() => isWatched() && run(), wait);
  };

  const onTouch = () => {
    const wasAway = !isWatched();
    touchedAt = Date.now();
    if (wasAway && isWatched()) run();
  };
  const onVisibility = () => {
    clearTimeout(timer);
    if (page.visibilityState !== 'visible') return;
    touchedAt = Date.now();
    run();
  };

  const options = { capture: true, passive: true };
  for (const touch of touches) page.addEventListener(touch, onTouch, options);
  page.addEventListener('visibilitychange', onVisibility);
  plan();
  return () => {
    isStopped = true;
    clearTimeout(timer);
    for (const touch of touches) page.removeEventListener(touch, onTouch, options);
    page.removeEventListener('visibilitychange', onVisibility);
  };
}
