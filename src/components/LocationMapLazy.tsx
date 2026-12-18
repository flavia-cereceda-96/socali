import { lazy, Suspense, useEffect, useState } from 'react';

// The map library only works in the browser, so it is loaded on demand after the page mounts.
const LazyMap = lazy(() => import('./LocationMap').then((m) => ({ default: m.LocationMap })));

interface LocationMapProps {
  latitude: number;
  longitude: number;
  address?: string;
  height?: number;
}

export function LocationMap(props: LocationMapProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const placeholder = (
    <div style={{ height: (props.height ?? 160) + 34 }} className="rounded-2xl border border-border bg-muted" />
  );
  if (!mounted) return placeholder;
  return (
    <Suspense fallback={placeholder}>
      <LazyMap {...props} />
    </Suspense>
  );
}
