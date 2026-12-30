import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Petit gestionnaire de requête API avec :
 * - état { data, loading, refreshing, error, fromCache } ;
 * - repli automatique sur un instantané hors-ligne si le serveur est injoignable ;
 * - rechargement manuel (pull-to-refresh).
 *
 * @param {() => Promise<any>} fetcher
 * @param {any[]} deps
 * @param {{ fallback?: () => any, immediate?: boolean }} options
 */
export function useApi(fetcher, deps = [], options = {}) {
  const { fallback, immediate = true } = options;
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const fallbackRef = useRef(fallback);
  fallbackRef.current = fallback;
  const mountedRef = useRef(true);

  const [state, setState] = useState(() => ({
    data: null,
    loading: immediate,
    refreshing: false,
    error: null,
    fromCache: false,
  }));

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const run = useCallback(async (mode = 'initial') => {
    setState((prev) => ({
      ...prev,
      loading: mode === 'initial' ? prev.data == null : prev.loading,
      refreshing: mode === 'refresh',
      error: mode === 'refresh' || mode === 'silent' ? prev.error : null,
    }));
    try {
      const data = await fetcherRef.current();
      if (!mountedRef.current) return data;
      setState({ data, loading: false, refreshing: false, error: null, fromCache: false });
      return data;
    } catch (error) {
      if (!mountedRef.current) return undefined;
      const canFallback = error?.isNetwork && typeof fallbackRef.current === 'function';
      if (canFallback) {
        const cached = await fallbackRef.current();
        if (cached !== undefined && cached !== null) {
          setState({ data: cached, loading: false, refreshing: false, error: null, fromCache: true });
          return cached;
        }
      }
      setState((prev) => ({ ...prev, loading: false, refreshing: false, error }));
      return undefined;
    }
  }, []);

  useEffect(() => {
    if (immediate) run('initial');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const setData = useCallback((updater) => {
    setState((prev) => ({
      ...prev,
      data: typeof updater === 'function' ? updater(prev.data) : updater,
    }));
  }, []);

  return {
    ...state,
    refresh: useCallback(() => run('refresh'), [run]),
    reload: useCallback(() => run('initial'), [run]),
    silentReload: useCallback(() => run('silent'), [run]),
    setData,
  };
}

export default useApi;
