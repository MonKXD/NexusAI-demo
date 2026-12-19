import { useEffect, useState } from 'react';
import { TEXT_EVENT, applyTextSize, isTextSize, readTextSize, type TextSize } from './textSize';

/** The current text size; every place that shows or changes it stays in step. */
export function useTextSize(): [TextSize, (s: TextSize) => void] {
  const [size, setSize] = useState<TextSize>(readTextSize);
  useEffect(() => {
    const on = () => { const v = document.documentElement.getAttribute('data-text'); if (isTextSize(v)) setSize(v); };
    window.addEventListener(TEXT_EVENT, on);
    return () => window.removeEventListener(TEXT_EVENT, on);
  }, []);
  return [size, (s) => applyTextSize(s, true)];
}
