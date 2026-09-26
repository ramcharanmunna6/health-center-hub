'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { SafeOfflineQueue, QueuedOfflineAction } from '../lib/offlineQueue';
import { speakToScreenReader } from '../lib/accessibility';

export type NetworkState = 'ONLINE' | 'OFFLINE' | 'RECONNECTING' | 'DEGRADED';

interface OfflineContextType {
  networkState: NetworkState;
  isOffline: boolean;
  isSyncing: boolean;
  lastSyncTime: string | null;
  offlineQueue: QueuedOfflineAction[];
  enqueueOfflineAction: (
    actionType: string,
    payload: Record<string, any>,
  ) => { success: boolean; error?: string };
  syncOfflineQueue: () => Promise<void>;
  clearQueue: () => void;
  pwaInstallable: boolean;
  triggerPwaInstall: () => Promise<void>;
}

const OfflineContext = createContext<OfflineContextType | undefined>(undefined);

export function OfflineProvider({ children }: { children: React.ReactNode }) {
  const [networkState, setNetworkState] = useState<NetworkState>('ONLINE');
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null);
  const [offlineQueue, setOfflineQueue] = useState<QueuedOfflineAction[]>([]);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);
  const [pwaInstallable, setPwaInstallable] = useState<boolean>(false);

  useEffect(() => {
    // Initial online/offline check
    if (typeof window !== 'undefined') {
      const initialOffline = !navigator.onLine;
      setNetworkState(initialOffline ? 'OFFLINE' : 'ONLINE');
      setOfflineQueue(SafeOfflineQueue.getQueue());

      const handleOnline = async () => {
        setNetworkState('RECONNECTING');
        speakToScreenReader('Connection restored. Checking for updates.', 'polite');
        await syncOfflineQueue();
        setNetworkState('ONLINE');
      };

      const handleOffline = () => {
        setNetworkState('OFFLINE');
        speakToScreenReader('You are offline. Showing available saved information.', 'polite');
      };

      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);

      // PWA Install Prompt Listener
      const handleBeforeInstallPrompt = (e: Event) => {
        e.preventDefault();
        setDeferredInstallPrompt(e);
        setPwaInstallable(true);
      };

      window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
        window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      };
    }
  }, []);

  const triggerPwaInstall = async (): Promise<void> => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choiceResult = await deferredInstallPrompt.userChoice;
      if (choiceResult.outcome === 'accepted') {
        console.log('[PWA] User accepted PWA install prompt');
      }
      setDeferredInstallPrompt(null);
      setPwaInstallable(false);
    }
  };

  const enqueueOfflineAction = (
    actionType: string,
    payload: Record<string, any>,
  ): { success: boolean; error?: string } => {
    const userScope = 'authenticated_user';
    const result = SafeOfflineQueue.enqueueAction(actionType, payload, userScope);
    if (result.success) {
      setOfflineQueue(SafeOfflineQueue.getQueue());
      speakToScreenReader(`Action queued offline: ${actionType}`);
    }
    return result;
  };

  const syncOfflineQueue = async (): Promise<void> => {
    const queue = SafeOfflineQueue.getQueue();
    if (queue.length === 0) return;

    setIsSyncing(true);
    for (const item of queue) {
      if (item.status === 'QUEUED' || item.status === 'FAILED') {
        SafeOfflineQueue.updateActionStatus(item.id, 'SYNCING');
        try {
          // Simulate server re-authorization & sync verification
          await new Promise((res) => setTimeout(res, 300));
          SafeOfflineQueue.updateActionStatus(item.id, 'SYNCED');
        } catch (err: any) {
          SafeOfflineQueue.updateActionStatus(
            item.id,
            'FAILED',
            err.message || 'Server re-authorization sync failed',
          );
        }
      }
    }
    setLastSyncTime(new Date().toLocaleTimeString());
    setOfflineQueue(SafeOfflineQueue.getQueue());
    setIsSyncing(false);
  };

  const clearQueue = (): void => {
    SafeOfflineQueue.clearQueue();
    setOfflineQueue([]);
  };

  const isOffline = networkState === 'OFFLINE';

  return (
    <OfflineContext.Provider
      value={{
        networkState,
        isOffline,
        isSyncing,
        lastSyncTime,
        offlineQueue,
        enqueueOfflineAction,
        syncOfflineQueue,
        clearQueue,
        pwaInstallable,
        triggerPwaInstall,
      }}
    >
      {/* Accessible Non-Alarming Network Status Notification Banner */}
      {networkState === 'OFFLINE' && (
        <div
          role="status"
          aria-live="polite"
          className="bg-amber-600 text-white text-xs font-semibold px-4 py-2 flex items-center justify-between shadow-md"
        >
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-amber-200 animate-pulse" />
            <span>You're offline. Showing available saved information.</span>
          </div>
          <span className="text-[10px] bg-amber-700/60 px-2 py-0.5 rounded border border-amber-400/40">
            Read-Only Mode
          </span>
        </div>
      )}

      {networkState === 'RECONNECTING' && (
        <div
          role="status"
          aria-live="polite"
          className="bg-teal-600 text-white text-xs font-semibold px-4 py-2 flex items-center justify-between shadow-md"
        >
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-teal-200 animate-spin" />
            <span>Connection restored. Checking for updates...</span>
          </div>
        </div>
      )}

      {children}
    </OfflineContext.Provider>
  );
}

export function useOffline() {
  const context = useContext(OfflineContext);
  if (!context) {
    throw new Error('useOffline must be used within an OfflineProvider');
  }
  return context;
}
