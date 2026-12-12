import { useLayoutEffect, useRef, useState, type FocusEvent, type ReactNode } from 'react';
import styles from './Tooltip.module.css';

const GAP = 6;
const VIEWPORT_MARGIN = 8;

interface Props {
  text: string;
  /** A single control. It keeps its own accessible name: the tooltip is a visual hint. */
  children: ReactNode;
}

/** Below the control and centred on it, kept inside the viewport. */
function place(tip: HTMLElement, anchor: Element) {
  const target = anchor.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = tip;

  const centred = target.left + target.width / 2 - width / 2;
  const maxLeft = window.innerWidth - width - VIEWPORT_MARGIN;
  const below = target.bottom + GAP;
  const fitsBelow = below + height + VIEWPORT_MARGIN <= window.innerHeight;

  tip.style.left = `${Math.max(VIEWPORT_MARGIN, Math.min(centred, maxLeft))}px`;
  tip.style.top = `${fitsBelow ? below : target.top - GAP - height}px`;
}

/**
 * A native popover because columns scroll: anything in the normal flow would be
 * clipped by them, while the top layer is above every overflow and transform.
 * The wrapper is `display: contents`, so adding a tooltip never changes layout.
 */
export function Tooltip({ text, children }: Props) {
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const tip = tipRef.current;
    const anchor = wrapperRef.current?.firstElementChild;
    if (!open || !tip || !anchor) return;
    tip.showPopover();
    place(tip, anchor);
  }, [open]);

  const hide = () => setOpen(false);

  return (
    <span
      ref={wrapperRef}
      className={styles.wrapper}
      // Touch has no hover: there the tooltip would appear on tap, over the result of the tap.
      onPointerEnter={(event) => event.pointerType !== 'touch' && setOpen(true)}
      onPointerLeave={hide}
      // A press starts a click or a drag; either way the hint has done its job.
      onPointerDown={hide}
      onKeyDown={hide}
      onFocus={(event: FocusEvent) => event.target.matches(':focus-visible') && setOpen(true)}
      onBlur={hide}
    >
      {children}
      {open && (
        <span ref={tipRef} popover="manual" className={styles.tip} aria-hidden="true">
          {text}
        </span>
      )}
    </span>
  );
}
