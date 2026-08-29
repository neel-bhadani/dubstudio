/** Format a file size in bytes to a human-readable MB string. */
export function formatFileSize(bytes) {
  if (!bytes) return '';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

/** Copy text to clipboard silently (no-op if API unavailable). */
export function copyToClipboard(text) {
  navigator.clipboard?.writeText(text);
}