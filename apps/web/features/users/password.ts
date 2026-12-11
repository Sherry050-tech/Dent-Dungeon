// features/users/password.ts  (12-character temporary password, no look-alike characters)
const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

export function generatePassword(length = 12): string {
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  let out = Array.from(bytes, (b) => CHARS[b % CHARS.length]).join("");
  // make sure it has a digit, an upper and a lower case letter
  if (!/\d/.test(out) || !/[A-Z]/.test(out) || !/[a-z]/.test(out)) out = `Ab2${out.slice(3)}`;
  return out;
}
