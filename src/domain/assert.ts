/**
 * Checked access for lists and maps whose element is known to exist (lint forbids `!`):
 * a broken invariant fails loudly here instead of spreading an `undefined`.
 */
export function item<T>(
  list: ArrayLike<T> & { at?: (i: number) => T | undefined },
  index: number,
): T {
  const value = index < 0 && list.at ? list.at(index) : list[index]
  if (value === undefined) throw new Error(`Missing item ${index} of ${list.length}`)
  return value
}

export function must<T>(value: T | undefined | null, what = 'value'): T {
  if (value === undefined || value === null) throw new Error(`Missing ${what}`)
  return value
}
