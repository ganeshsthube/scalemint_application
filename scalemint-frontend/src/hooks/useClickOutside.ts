import { useEffect, type RefObject } from 'react';

// Calls onOutside when a pointer event lands outside the given element - used to close
// dropdown/popover panels (notifications, upcoming meetings) without a second click on the trigger.
export function useClickOutside(ref: RefObject<HTMLElement | null>, enabled: boolean, onOutside: () => void) {
  useEffect(() => {
    if (!enabled) return;

    function handlePointerDown(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        onOutside();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [ref, enabled, onOutside]);
}
