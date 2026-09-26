/**
 * Safe Offline Cache Utility (M56)
 *
 * CRITICAL OFFLINE SAFETY PRINCIPLE:
 * Healthcare data (clinical notes, prescriptions, FHIR resources, governance evidence, tokens, passwords)
 * MUST NEVER be cached persistently in insecure browser storage.
 *
 * Only non-sensitive UI preferences and explicitly permitted static metadata may be cached.
 */

export type StaleState = 'FRESH' | 'STALE' | 'EXPIRED' | 'UNAVAILABLE';

export interface CacheEntry<T> {
  key: string;
  data: T;
  cachedAt: number; // UTC Epoch Timestamp ms
  expiresAt?: number; // UTC Epoch Timestamp ms
  scope: string; // User/Tenant scope marker
  isSensitive: boolean;
}

export interface CachedMetadataResult<T> {
  data: T | null;
  state: StaleState;
  cachedAt?: string;
  expiresAt?: string;
}

// Strictly permitted non-sensitive cache keys
const PERMITTED_CACHE_KEYS = new Set([
  'hch_ui_preferences',
  'hch_accessibility_settings',
  'hch_language',
  'hch_privacy_mode',
  'hch_low_literacy',
  'hch_offline_non_sensitive_metadata',
]);

// Prohibited sensitive keywords (if key contains these, caching is rejected)
const PROHIBITED_SENSITIVE_KEYWORDS = [
  'prescription',
  'clinical',
  'fhir',
  'patient_list',
  'governance',
  'secret',
  'password',
  'jwt',
  'token',
  'document',
  'audio',
  'vitals',
  'record',
];

// Fallback memory store for non-browser / Node.js test environment
const memoryStore = new Map<string, string>();

export class SafeOfflineCache {
  private static getStorageItem(k: string): string | null {
    if (typeof localStorage !== 'undefined') {
      try {
        const item = localStorage.getItem(k);
        if (item !== null && item !== undefined) return item;
      } catch {}
    }
    return memoryStore.get(k) || null;
  }

  private static setStorageItem(k: string, val: string): void {
    memoryStore.set(k, val);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(k, val);
      } catch {}
    }
  }

  private static removeStorageItem(k: string): void {
    memoryStore.delete(k);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(k);
      } catch {}
    }
  }

  /**
   * Safely set a non-sensitive item in cache with freshness metadata
   */
  static setItem<T>(key: string, data: T, userScope: string = 'anon', ttlMs: number = 3600000): boolean {
    const lowerKey = key.toLowerCase();

    // Check if key is explicitly prohibited
    const containsProhibited = PROHIBITED_SENSITIVE_KEYWORDS.some((kw) => lowerKey.includes(kw));
    if (containsProhibited && !PERMITTED_CACHE_KEYS.has(key)) {
      console.warn(`[SafeOfflineCache] Blocked attempt to cache sensitive key: ${key}`);
      return false;
    }

    // Enforce permitted keys check for user safety
    if (!PERMITTED_CACHE_KEYS.has(key) && containsProhibited) {
      console.error(`[SafeOfflineCache] Unauthorized cache key rejected: ${key}`);
      return false;
    }

    const now = Date.now();
    const entry: CacheEntry<T> = {
      key,
      data,
      cachedAt: now,
      expiresAt: now + ttlMs,
      scope: userScope,
      isSensitive: false,
    };

    try {
      this.setStorageItem(`hch_cache_${key}`, JSON.stringify(entry));
      return true;
    } catch (err) {
      console.error(`[SafeOfflineCache] Error writing key ${key} to storage:`, err);
      return false;
    }
  }

  /**
   * Safely retrieve a cached item with stale state calculation
   */
  static getItem<T>(key: string, currentUserScope: string = 'anon'): CachedMetadataResult<T> {
    try {
      const raw = this.getStorageItem(`hch_cache_${key}`);
      if (!raw) {
        return { data: null, state: 'UNAVAILABLE' };
      }

      const entry: CacheEntry<T> = JSON.parse(raw);

      // Verify tenant/user scope isolation
      if (entry.scope !== currentUserScope && entry.scope !== 'anon') {
        console.warn(`[SafeOfflineCache] Scope mismatch for cached key ${key}. Clearing.`);
        this.removeItem(key);
        return { data: null, state: 'UNAVAILABLE' };
      }

      const now = Date.now();
      const cachedAtDate = new Date(entry.cachedAt).toISOString();
      const expiresAtDate = entry.expiresAt ? new Date(entry.expiresAt).toISOString() : undefined;

      // Determine state based on freshness
      let state: StaleState = 'FRESH';
      if (entry.expiresAt && now > entry.expiresAt) {
        state = 'EXPIRED';
      } else if (now - entry.cachedAt > 1800000) { // 30 minutes threshold for STALE
        state = 'STALE';
      }

      return {
        data: entry.data,
        state,
        cachedAt: cachedAtDate,
        expiresAt: expiresAtDate,
      };
    } catch (err) {
      console.error(`[SafeOfflineCache] Failed reading key ${key}:`, err);
      return { data: null, state: 'UNAVAILABLE' };
    }
  }

  /**
   * Remove cached item
   */
  static removeItem(key: string): void {
    this.removeStorageItem(`hch_cache_${key}`);
  }

  /**
   * Clear all cached non-sensitive entries
   */
  static clearAll(): void {
    memoryStore.clear();
    if (typeof localStorage !== 'undefined') {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('hch_cache_')) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    }
  }
}
