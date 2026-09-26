/**
 * Accessibility & WCAG 2.1 AA Utilities (M56)
 */

export type ScreenReaderPriority = 'polite' | 'assertive';

/**
 * Announces a message to screen readers via an aria-live region dynamically appended to the DOM
 */
export function speakToScreenReader(message: string, priority: ScreenReaderPriority = 'polite'): void {
  if (typeof window === 'undefined') return;

  let liveRegion = document.getElementById('hch-a11y-live-region');
  if (!liveRegion) {
    liveRegion = document.createElement('div');
    liveRegion.id = 'hch-a11y-live-region';
    liveRegion.className = 'sr-only';
    liveRegion.setAttribute('aria-live', priority);
    liveRegion.setAttribute('aria-atomic', 'true');
    document.body.appendChild(liveRegion);
  } else {
    liveRegion.setAttribute('aria-live', priority);
  }

  // Brief text clear then update to ensure screen reader triggers announcement
  liveRegion.textContent = '';
  setTimeout(() => {
    if (liveRegion) {
      liveRegion.textContent = message;
    }
  }, 100);
}

/**
 * Trap keyboard focus within a modal element for accessibility compliance
 */
export function trapFocus(container: HTMLElement, event: KeyboardEvent): void {
  if (event.key !== 'Tab') return;

  const focusables = container.querySelectorAll<HTMLElement>(
    'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
  );
  if (focusables.length === 0) return;

  const first = focusables[0];
  const last = focusables[focusables.length - 1];

  if (event.shiftKey) {
    if (document.activeElement === first) {
      last.focus();
      event.preventDefault();
    }
  } else {
    if (document.activeElement === last) {
      first.focus();
      event.preventDefault();
    }
  }
}

/**
 * Handle key press for accessible clickable non-button elements (divs/spans with role="button")
 */
export function handleAccessibleClick(
  event: React.KeyboardEvent | KeyboardEvent,
  onClick: () => void
): void {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    onClick();
  }
}
