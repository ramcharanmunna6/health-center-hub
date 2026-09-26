/**
 * Safe Offline Action Queue (M56)
 *
 * CRITICAL SAFETY PRINCIPLE:
 * High-risk clinical, financial, administrative, governance, or consent actions
 * MUST NEVER be queued offline or assumed pre-authorized.
 *
 * Server-side authorization and state verification is mandatory upon sync.
 */

export type QueuedActionStatus =
  | 'QUEUED'
  | 'SYNCING'
  | 'SYNCED'
  | 'FAILED'
  | 'EXPIRED'
  | 'REQUIRES_REVIEW';

export interface QueuedOfflineAction {
  id: string;
  actionType: string;
  timestamp: number;
  idempotencyKey: string;
  userScope: string;
  payload: Record<string, any>;
  status: QueuedActionStatus;
  errorMessage?: string;
  syncAttempts: number;
}

// Strictly allowed low-risk action types
const PERMITTED_OFFLINE_ACTION_TYPES = new Set([
  'UPDATE_UI_PREFERENCE',
  'SAVE_LOCAL_DRAFT_NOTE',
  'OFFLINE_NAVIGATION_BOOKMARK',
  'TOGGLE_ACCESSIBILITY_SETTING',
]);

// High-risk prohibited action keywords
const PROHIBITED_ACTION_KEYWORDS = [
  'PRESCRIBE',
  'APPROVE_NOTE',
  'MODIFY_CONSENT',
  'VERIFY_IDENTITY',
  'DELETE_RECORD',
  'FHIR_EXPORT',
  'FHIR_IMPORT',
  'GOVERNANCE_SIGN_OFF',
  'SAFETY_FREEZE_RELEASE',
  'MUTATE_QUEUE',
  'ASSIGN_STAFF',
];

export class SafeOfflineQueue {
  private static STORAGE_KEY = 'hch_offline_action_queue';

  /**
   * Enqueue a safe offline action
   */
  static enqueueAction(
    actionType: string,
    payload: Record<string, any>,
    userScope: string,
  ): { success: boolean; action?: QueuedOfflineAction; error?: string } {
    const upperType = actionType.toUpperCase();

    // Verify action is not prohibited
    const isProhibited = PROHIBITED_ACTION_KEYWORDS.some((kw) => upperType.includes(kw));
    if (isProhibited || !PERMITTED_OFFLINE_ACTION_TYPES.has(actionType)) {
      const errorMsg = `High-risk healthcare action '${actionType}' cannot be performed offline. Server connection required.`;
      console.warn(`[SafeOfflineQueue] ${errorMsg}`);
      return { success: false, error: errorMsg };
    }

    const idempotencyKey = `idemp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const action: QueuedOfflineAction = {
      id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      actionType,
      timestamp: Date.now(),
      idempotencyKey,
      userScope,
      payload,
      status: 'QUEUED',
      syncAttempts: 0,
    };

    const queue = this.getQueue();
    queue.push(action);
    this.saveQueue(queue);

    return { success: true, action };
  }

  private static queueMemoryStore: string | null = null;

  /**
   * Retrieve current queued actions
   */
  static getQueue(): QueuedOfflineAction[] {
    try {
      let raw: string | null = null;
      if (typeof localStorage !== 'undefined') {
        try {
          raw = localStorage.getItem(this.STORAGE_KEY);
        } catch {}
      }
      if (!raw) {
        raw = this.queueMemoryStore;
      }
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  /**
   * Update status of a queued action
   */
  static updateActionStatus(
    id: string,
    status: QueuedActionStatus,
    errorMessage?: string,
  ): void {
    const queue = this.getQueue();
    const index = queue.findIndex((a) => a.id === id);
    if (index !== -1) {
      queue[index].status = status;
      queue[index].syncAttempts += 1;
      if (errorMessage) {
        queue[index].errorMessage = errorMessage;
      }
      this.saveQueue(queue);
    }
  }

  /**
   * Clear completed or expired items from queue
   */
  static removeAction(id: string): void {
    const queue = this.getQueue().filter((a) => a.id !== id);
    this.saveQueue(queue);
  }

  /**
   * Clear all queued items
   */
  static clearQueue(): void {
    this.queueMemoryStore = null;
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(this.STORAGE_KEY);
      } catch {}
    }
  }

  private static saveQueue(queue: QueuedOfflineAction[]): void {
    const serialized = JSON.stringify(queue);
    this.queueMemoryStore = serialized;
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(this.STORAGE_KEY, serialized);
      } catch {}
    }
  }
}
