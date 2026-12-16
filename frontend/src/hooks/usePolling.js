import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Polls one API endpoint with a single in-flight request at a time.
 * Timers and pending fetches are always cleaned up on unmount.
 */
export function usePolling(fetcher, { intervalMs = 4000, enabled = true, key = '' } = {}) {
  const [state, setState] = useState({
    data: null,
    loading: true,
    error: null,
    lastFetchedAt: null,
  });

  const fetcherRef = useRef(fetcher);
  const inFlightRef = useRef(false);
  const controllerRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      controllerRef.current?.abort();
    };
  }, []);

  const run = useCallback(async () => {
    if (inFlightRef.current) return undefined;
    inFlightRef.current = true;

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    if (mountedRef.current) {
      setState((previous) => ({ ...previous, loading: true, error: null }));
    }

    try {
      const data = await fetcherRef.current(controller.signal);
      if (mountedRef.current && !controller.signal.aborted) {
        setState({
          data,
          loading: false,
          error: null,
          lastFetchedAt: new Date(),
        });
      }
      return data;
    } catch (error) {
      if (error.name !== 'AbortError' && mountedRef.current && !controller.signal.aborted) {
        setState((previous) => ({
          ...previous,
          loading: false,
          error: error.message || 'Request failed.',
        }));
      }
      return undefined;
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    run();
    const interval = setInterval(run, intervalMs);
    return () => {
      clearInterval(interval);
      controllerRef.current?.abort();
      inFlightRef.current = false;
    };
  }, [enabled, intervalMs, run, key]);

  return { ...state, refresh: run };
}
