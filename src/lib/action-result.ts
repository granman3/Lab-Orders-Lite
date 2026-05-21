// All Server Actions return this shape. A single discriminated union lets every form
// render errors uniformly without each one inventing its own error contract.

export type ActionResult<T = void> =
  | { success: true; data: T }
  | { success: false; formError?: string; fieldErrors?: Record<string, string[]> };

export const ok = <T>(data: T): ActionResult<T> => ({ success: true, data });

export const fail = <T = void>(
  formError?: string,
  fieldErrors?: Record<string, string[]>,
): ActionResult<T> => ({ success: false, formError, fieldErrors });
