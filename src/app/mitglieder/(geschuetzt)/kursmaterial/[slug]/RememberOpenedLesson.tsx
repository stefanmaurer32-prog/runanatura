'use client';

import { useEffect, useRef } from 'react';
import { rememberOpenedLesson } from './actions';

export default function RememberOpenedLesson({ slug, lessonId, version }: { slug: string; lessonId: string; version: number }) {
  const recorded = useRef('');

  useEffect(() => {
    const current = `${slug}/${lessonId}/${version}`;
    function remember() {
      if (document.visibilityState !== 'visible' || recorded.current === current) return;
      recorded.current = current;
      void rememberOpenedLesson(slug, lessonId, version).catch(() => {
        if (recorded.current === current) recorded.current = '';
      });
    }

    remember();
    document.addEventListener('visibilitychange', remember);
    return () => document.removeEventListener('visibilitychange', remember);
  }, [slug, lessonId, version]);

  return null;
}
