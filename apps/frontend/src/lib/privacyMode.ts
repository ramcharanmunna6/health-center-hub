/**
 * Mobile & Desktop Privacy Mode Manager (M56)
 */

import { SafeOfflineCache } from './offlineCache';
import { speakToScreenReader } from './accessibility';

export class PrivacyModeManager {
  private static STORAGE_KEY = 'hch_privacy_mode';

  /**
   * Check if Privacy Mode is enabled
   */
  static isPrivacyModeEnabled(): boolean {
    const cached = SafeOfflineCache.getItem<boolean>(this.STORAGE_KEY);
    return cached.data === true;
  }

  /**
   * Toggle Privacy Mode state
   */
  static setPrivacyMode(enabled: boolean): void {
    SafeOfflineCache.setItem(this.STORAGE_KEY, enabled);
    speakToScreenReader(`Privacy mode ${enabled ? 'enabled. Sensitive health details hidden.' : 'disabled.'}`);

    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(new CustomEvent('hch_privacy_mode_change', { detail: { enabled } }));
      } catch {}
    }
  }

  /**
   * Mask sensitive string when Privacy Mode is active
   */
  static maskSensitiveValue(value: string, fallbackText: string = '••• [Sensitive Data Hidden in Privacy Mode]'): string {
    if (this.isPrivacyModeEnabled()) {
      return fallbackText;
    }
    return value;
  }

  /**
   * Safe spoken text formulation for voice responses
   */
  static getSpokenResponseText(originalText: string, containsPhi: boolean): string {
    if (containsPhi && this.isPrivacyModeEnabled()) {
      return 'Sensitive health details are available on-screen in Privacy Mode.';
    }
    return originalText;
  }

  /**
   * Initialize mobile visibility background listener to auto-mask screen when app is hidden/backgrounded
   */
  static initVisibilityListener(onBackgroundStateChange?: (hidden: boolean) => void): () => void {
    if (typeof window === 'undefined') return () => {};

    const handleVisibilityChange = () => {
      const isHidden = document.hidden;
      if (isHidden && this.isPrivacyModeEnabled()) {
        console.log('[PrivacyModeManager] Application backgrounded. Masking active UI views.');
      }
      if (onBackgroundStateChange) {
        onBackgroundStateChange(isHidden);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }
}
