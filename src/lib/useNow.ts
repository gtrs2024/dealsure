import { useEffect, useState } from 'react';

/** The current time. Keeps countdowns moving while the page is open. */
export function useNow() {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((count) => count + 1), 30_000);
    return () => clearInterval(timer);
  }, []);
  return Date.now();
}
