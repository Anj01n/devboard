import { useId, type InputHTMLAttributes } from 'react';
import styles from './FormField.module.css';

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  hint?: string;
};

/**
 * Label, input and message, wired together for screen readers: the error is
 * linked through aria-describedby and flagged with aria-invalid, so it is
 * announced when the field is focused — not only shown in red.
 */
export function FormField({ label, error, hint, ...inputProps }: Props) {
  const id = useId();
  const messageId = `${id}-message`;
  const message = error ?? hint;

  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <input
        id={id}
        className={styles.input}
        aria-invalid={error ? true : undefined}
        aria-describedby={message ? messageId : undefined}
        {...inputProps}
      />
      {message && (
        <p id={messageId} className={error ? styles.error : styles.hint}>
          {message}
        </p>
      )}
    </div>
  );
}
