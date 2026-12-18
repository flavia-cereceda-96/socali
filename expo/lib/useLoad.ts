import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Loads a screen's data when the screen gains focus and whenever `key` changes, keeping what is on screen until the
 * new answer arrives. `failed` is true after a load that threw; `reload` runs it again.
 */
export function useLoad<T>(key: string, load: () => Promise<T>) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const latest = useRef(load);
  const run = useRef(0);

  useEffect(() => {
    latest.current = load;
  });

  const reload = useCallback(async () => {
    const mine = ++run.current;
    try {
      const next = await latest.current();
      if (mine !== run.current) return;
      setData(next);
      setFailed(false);
    } catch {
      if (mine === run.current) setFailed(true);
    } finally {
      if (mine === run.current) setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reload();
      // `key` restarts the load when what the screen asks for changes.
    }, [reload, key]),
  );

  return { data, setData, failed, loading, reload };
}
