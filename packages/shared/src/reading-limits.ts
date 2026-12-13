// Leave 20 KB of D1's 2,000,000-byte row budget for bounded metadata and record overhead.
export const MAX_ROW_TEXT_BYTES = 1_980_000;
export const MAX_SESSION_BYTES = 8_000_000;
export const ROW_SIZE_ERROR = 'This text, selection or note is too large to sync. Split it into smaller parts.';
export const SESSION_SIZE_ERROR = 'This reading exceeds the 8 MB sync limit. Split it into smaller readings.';
