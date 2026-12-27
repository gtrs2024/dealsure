import { useState } from 'react';

/** Runs a request, tracks whether it is busy, and keeps the reason if it fails so the screen can show it. */
export function useAction() {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (task: () => Promise<unknown>) => {
    setIsBusy(true);
    setError('');
    try {
      await task();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      return false;
    } finally {
      setIsBusy(false);
    }
  };

  return { isBusy, error, setError, run };
}
