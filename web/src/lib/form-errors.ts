import { ApiError } from '../api/errors';

export interface FormErrors {
  /** Messages keyed by field name, shown under the matching input. */
  fields: Record<string, string>;
  /** A message about the form as a whole, shown above the submit button. */
  form: string | null;
}

/**
 * Turns an API failure into something a form can display. The server is the
 * source of truth for validation — the browser's `required`/`minLength` only
 * give faster feedback — so its per-field details are mapped back to inputs.
 */
export function toFormErrors(error: unknown): FormErrors {
  if (!(error instanceof ApiError)) {
    return { fields: {}, form: 'Something went wrong. Please try again.' };
  }

  if (error.status === 400 && error.details.length > 0) {
    const fields: Record<string, string> = {};
    for (const issue of error.details) fields[issue.path] ??= issue.message;
    return { fields, form: null };
  }

  if (error.status === 409) {
    return { fields: { email: 'This email is already registered.' }, form: null };
  }

  return { fields: {}, form: error.message };
}
