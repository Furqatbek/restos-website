'use client';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { YANDEX_METRIKA_ID } from '@/lib/analytics-config';

// Moving between pages of this site does not reload the browser page, so
// Metrika would count only the first page of a visit. Report each later one.
export default function MetrikaHits() {
  const pathname = usePathname();
  const previous = useRef(null);

  useEffect(() => {
    const url = window.location.href;
    // The first page is reported by the counter's own init.
    if (previous.current && previous.current !== url && YANDEX_METRIKA_ID > 0 && typeof window.ym === 'function') {
      window.ym(YANDEX_METRIKA_ID, 'hit', url, { referer: previous.current });
    }
    previous.current = url;
  }, [pathname]);

  return null;
}
