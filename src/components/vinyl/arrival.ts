import { useEffect, useRef } from 'react';

// Hold a side panel back until whatever was standing behind it has moved on.
export function useArrival(at: string) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || matchMedia('(max-width: 860px) and (orientation: portrait), (max-height: 520px)').matches) return;
    const show = ref.current?.animate([{ opacity: 0 }, { opacity: 0, offset: .6 }, { opacity: 1 }], { duration: 1000, easing: 'ease-out' });
    return () => show?.cancel();
  }, [at]);
  return ref;
}
