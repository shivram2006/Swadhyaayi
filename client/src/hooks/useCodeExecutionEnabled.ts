import { useEffect, useState } from 'react';
import axios from 'axios';

let cachedValue: boolean | null = null;
let inflight: Promise<boolean> | null = null;

export function resetFeaturesCacheForTest() {
  cachedValue = null;
  inflight = null;
}

export function useCodeExecutionEnabled(): { enabled: boolean; loaded: boolean } {
  const [enabled, setEnabled] = useState<boolean>(cachedValue ?? true);
  const [loaded, setLoaded] = useState<boolean>(cachedValue !== null);

  useEffect(() => {
    if (cachedValue !== null) {
      setEnabled(cachedValue);
      setLoaded(true);
      return;
    }
    if (!inflight) {
      inflight = axios
        .get('/features')
        .then((res) => Boolean(res.data?.data?.codeExecution))
        .catch(() => false)
        .finally(() => {
          inflight = null;
        });
    }
    let mounted = true;
    inflight.then((val) => {
      cachedValue = val;
      if (mounted) {
        setEnabled(val);
        setLoaded(true);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  return { enabled, loaded };
}
