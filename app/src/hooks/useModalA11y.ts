import { RefObject, useEffect, useRef } from 'react';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function useModalA11y(
  active: boolean,
  onClose: () => void,
  containerRef: RefObject<HTMLElement | null>
): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!active) return;
    const node = containerRef.current;
    const previous = document.activeElement as HTMLElement | null;

    const items = () =>
      Array.from(node?.querySelectorAll<HTMLElement>(FOCUSABLE) || []).filter(
        el => !el.hasAttribute('disabled') && el.offsetParent !== null
      );

    const first = items()[0];
    first?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !node) return;
      const list = items();
      if (list.length === 0) return;
      const start = list[0];
      const end = list[list.length - 1];
      if (event.shiftKey && document.activeElement === start) {
        event.preventDefault();
        end.focus();
      } else if (!event.shiftKey && document.activeElement === end) {
        event.preventDefault();
        start.focus();
      }
    };

    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
    // onClose is read from a ref so identity changes (inline handlers) do not
    // re-run the effect — otherwise first.focus() steals caret on every keystroke.
  }, [active, containerRef]);
}
