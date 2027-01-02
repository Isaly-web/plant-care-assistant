// The word a person types before "Radera allt" can be pressed (FOUNDATION.md, "Delete my data").
export const DELETE_CONFIRM_WORD = "RADERA";

/** Exact word only; spaces around it are ignored because phone keyboards add them. */
export function isDeleteConfirmed(typed: string): boolean {
  return typed.trim() === DELETE_CONFIRM_WORD;
}
