/** The ids of a field's messages (see FieldFrame), for the input's aria-describedby. */
export function describedBy(inputId: string, error?: string, hint?: string) {
  return [error && `${inputId}-error`, hint && `${inputId}-hint`].filter(Boolean).join(' ') || undefined
}
