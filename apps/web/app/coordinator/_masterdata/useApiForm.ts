'use client';

// Save state for one master data form: sending, the field errors and the alert from the API.
import { useState } from 'react';
import { splitApiError, withoutFieldError, type SplitError } from '@/lib/masterdata';

const NO_ERRORS: SplitError = { fields: {}, alert: null };

/**
 * Wraps a save call. On failure the API's errors are split into field messages and one alert
 * (see splitApiError), and `submit` resolves to undefined so the form stays open.
 * Call `clearField` when a field changes, so its old message does not stay under the new value.
 */
export function useApiForm(formFields: readonly string[]) {
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<SplitError>(NO_ERRORS);

  async function submit<T>(save: () => Promise<T>): Promise<T | undefined> {
    setSaving(true);
    setErrors(NO_ERRORS);
    try {
      return await save();
    } catch (err) {
      setErrors(splitApiError(err, formFields));
      return undefined;
    } finally {
      setSaving(false);
    }
  }

  function clearField(field: string) {
    setErrors((current) => withoutFieldError(current, field));
  }

  return { saving, fieldErrors: errors.fields, alert: errors.alert, submit, clearField };
}
