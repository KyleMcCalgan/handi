// The eight-character codes people read out to each other: friend codes and scorecard codes. Pure.

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I

export function newCode() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
}

/** A code as people read it: ABCD 2345. */
export const codeText = (code) => `${code.slice(0, 4)} ${code.slice(4)}`;

export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
