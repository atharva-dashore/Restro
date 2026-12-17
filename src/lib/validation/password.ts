/** Common passwords of 8+ characters that guessing tools try first. */
const COMMON = new Set(
  ("password passw0rd password1 password12 password123 password@123 12345678 123456789 1234567890 0123456789 987654321 9876543210 11111111 00000000 88888888 " +
    "12341234 qwertyui qwertyuiop qwerty123 1q2w3e4r 1qaz2wsx abcd1234 abc12345 abcdefgh iloveyou sunshine princess football welcome1 welcome123 " +
    "admin123 admin@123 administrator restaurant restro123 india123 india@123 letmein1 superman changeme").split(" "),
);

export function tooCommon(password: string, email: string): boolean {
  const p = password.toLowerCase();
  return COMMON.has(p) || /^(.)\1+$/.test(p) || p === email.toLowerCase() || p === email.toLowerCase().split("@")[0];
}
