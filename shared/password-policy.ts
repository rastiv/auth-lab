// Password rules for new passwords (sign-up, reset, change), shared by the
// forms and the server. NIST SP 800-63B rev. 4: length is what counts, so
// no composition rules (an uppercase letter, a digit, a symbol), no forced
// expiry; instead every new password is checked against known breaches
// (Have I Been Pwned, on the server).

/** NIST's minimum for a password that is the only factor (no 2FA). */
export const PASSWORD_MIN_LENGTH = 15

/**
 * Long enough for any passphrase or password manager (NIST: allow at least
 * 64), short enough that hashing can't be abused to burn CPU.
 */
export const PASSWORD_MAX_LENGTH = 128
