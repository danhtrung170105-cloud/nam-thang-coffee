import { useEffect, useState } from 'react';

export function useLanguage() {
  const [language, setLanguage] = useState(() => localStorage.getItem('nam-thang-language') || 'vi');
  useEffect(() => {
    const update = (event) => setLanguage(event.detail || localStorage.getItem('nam-thang-language') || 'vi');
    window.addEventListener('namthang-language-change', update);
    return () => window.removeEventListener('namthang-language-change', update);
  }, []);
  return language;
}

