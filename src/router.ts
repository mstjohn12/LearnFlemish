import { useEffect, useState } from 'react';

export function useRoute(): string[] {
  const get = () => (location.hash.replace(/^#\/?/, '') || 'learn').split('/');
  const [r, setR] = useState(get);
  useEffect(() => {
    const f = () => setR(get());
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return r;
}
export const go = (path: string) => { location.hash = '/' + path; };
