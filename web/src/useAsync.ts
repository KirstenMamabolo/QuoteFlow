import { useCallback, useEffect, useRef, useState } from 'react';

interface State<T> {
  key: string;
  data: T | null;
  error: Error | null;
}

/**
 * Load data for a page. Re-runs when `deps` change or `reload()` is called, ignores responses
 * that arrive after a newer request started, and derives `loading` instead of storing it.
 */
export function useAsync<T>(load: () => Promise<T>, deps: readonly unknown[]) {
  const [version, setVersion] = useState(0);
  const requestKey = `${JSON.stringify(deps)}#${version}`;
  const [state, setState] = useState<State<T>>({ key: '', data: null, error: null });

  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    let cancelled = false;
    loadRef.current().then(
      (data) => !cancelled && setState({ key: requestKey, data, error: null }),
      (error: Error) => !cancelled && setState((s) => ({ key: requestKey, data: s.data, error })),
    );
    return () => {
      cancelled = true;
    };
  }, [requestKey]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const setData = useCallback((data: T) => setState((s) => ({ ...s, data })), []);

  return {
    data: state.data,
    error: state.error,
    loading: state.key !== requestKey,
    reload,
    setData,
  };
}
