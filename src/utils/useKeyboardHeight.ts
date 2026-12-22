import { useEffect, useRef, useState } from 'react';

const KEYBOARD_MIN = 150;

/** Tinggi layar yang benar-benar terlihat saat keyboard HP terbuka, atau null bila tertutup. */
export function useKeyboardHeight(typing: boolean): number | null {
  const [height, setHeight] = useState<number | null>(null);
  // Tinggi terbesar pada lebar layar ini = tinggi tanpa keyboard
  const tallest = useRef({ width: 0, height: 0 });

  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const update = () => {
      const width = window.innerWidth;
      if (tallest.current.width !== width) tallest.current = { width, height: 0 };
      tallest.current.height = Math.max(tallest.current.height, view.height);
      const open = typing && tallest.current.height - view.height > KEYBOARD_MIN;
      setHeight(open ? Math.round(view.height) : null);
      // iOS menggeser halaman saat keyboard muncul; kembalikan karena isinya sudah muat
      if (open) window.scrollTo(0, 0);
    };
    update();
    view.addEventListener('resize', update);
    return () => view.removeEventListener('resize', update);
  }, [typing]);

  return height;
}
