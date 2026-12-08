const memoryFallback = new Map<string, string>();

/**
 * Safe wrapper around localStorage with an in-memory Map fallback
 * for restricted environments (ENT, sandboxed iframes, kiosk browsers)
 * where direct localStorage access throws a SecurityError.
 */
export function safeGetItem(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const value = window.localStorage.getItem(key);
      if (value !== null) {
        return value;
      }
    }
  } catch {
    // Fall back to in-memory storage
  }
  return memoryFallback.get(key) ?? null;
}

/**
 * Stores a key/value pair safely. Returns true if persisted to localStorage,
 * or false if stored only in the in-memory fallback (e.g. SecurityError or QuotaExceededError).
 */
export function safeSetItem(key: string, value: string): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
      memoryFallback.delete(key);
      return true;
    }
  } catch {
    // Fall back to in-memory storage
  }
  memoryFallback.set(key, value);
  return false;
}

export function safeRemoveItem(key: string): void {
  memoryFallback.delete(key);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}
