/** Count UTF-8 bytes without allocating an encoded copy or requiring TextEncoder on old browsers. */
export function exceedsUtf8Limit(text: string, limit: number): boolean {
  if (text.length > limit) return true;
  let size = 0;
  for (const char of text) {
    const point = char.codePointAt(0)!;
    size += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
    if (size > limit) return true;
  }
  return false;
}
