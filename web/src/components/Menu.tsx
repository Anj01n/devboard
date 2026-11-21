import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from 'react';
import controls from '../styles/controls.module.css';
import { Icon } from './Icon';
import styles from './Menu.module.css';

interface Props {
  label: string;
  children: ReactNode;
}

/**
 * A native popover: Escape, outside clicks and focus return come from the
 * browser. Positioned before it opens, so it never flashes at the default spot.
 */
export function Menu({ label, children }: Props) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const popover = popoverRef.current;
    const trigger = triggerRef.current;
    if (!popover || !trigger) return;

    const place = () => {
      const rect = trigger.getBoundingClientRect();
      popover.style.top = `${rect.bottom + 4}px`;
      popover.style.right = `${window.innerWidth - rect.right}px`;
    };
    popover.addEventListener('beforetoggle', place);
    return () => popover.removeEventListener('beforetoggle', place);
  }, []);

  const closeOnSelect = (event: MouseEvent) => {
    if ((event.target as HTMLElement).closest('button')) popoverRef.current?.hidePopover();
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={controls.iconButton}
        aria-label={label}
        popoverTarget={id}
      >
        <Icon name="more" />
      </button>
      <div ref={popoverRef} id={id} popover="auto" className={styles.menu} onClick={closeOnSelect}>
        {children}
      </div>
    </>
  );
}

interface ItemProps {
  onSelect: () => void;
  tone?: 'default' | 'danger';
  children: ReactNode;
}

export function MenuItem({ onSelect, tone = 'default', children }: ItemProps) {
  return (
    <button type="button" className={styles.item} data-tone={tone} onClick={onSelect}>
      {children}
    </button>
  );
}
