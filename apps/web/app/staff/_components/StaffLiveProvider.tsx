'use client';

// Live updates for the staff area: keeps a socket open while a staff member is logged in, shows a
// toast when their duties change, and shares the unread count and a "data changed" counter.
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { DutiesRevisedEvent, NotificationsResponse } from '@/lib/my-duties';
import { connectSocket } from '@/lib/socket';
import { getToken } from '@/lib/token';
import { Toast } from './Toast';

type StaffLive = {
  // Goes up by one on every duties:revised event; pages reload their data when it changes.
  revision: number;
  unreadCount: number;
  refreshUnread: () => void;
};

const StaffLiveContext = createContext<StaffLive | null>(null);

/**
 * Connects the socket when it mounts and disconnects when it unmounts. It sits inside the staff
 * RoleGuard, which stops rendering it on logout, so logging out always closes the connection.
 */
export function StaffLiveProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [revision, setRevision] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const refreshUnread = useCallback(() => {
    apiFetch<NotificationsResponse>('/me/notifications')
      .then((result) => setUnreadCount(result.unreadCount))
      // The badge is a hint; the notifications page shows the real error if the API is down.
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    refreshUnread();
    const token = getToken();
    if (!token) return;
    const socket = connectSocket(token);
    socket.on('duties:revised', (event: DutiesRevisedEvent) => {
      setToast(event.message);
      setRevision((n) => n + 1);
      refreshUnread();
    });
    return () => {
      socket.disconnect();
    };
    // Reconnect only when a different person logs in.
  }, [user?.id, refreshUnread]);

  const closeToast = useCallback(() => setToast(null), []);

  return (
    <StaffLiveContext.Provider value={{ revision, unreadCount, refreshUnread }}>
      {children}
      {toast && <Toast message={toast} onClose={closeToast} />}
    </StaffLiveContext.Provider>
  );
}

/** Reads the live state. Must be used inside StaffLiveProvider. */
export function useStaffLive(): StaffLive {
  const context = useContext(StaffLiveContext);
  if (!context) throw new Error('useStaffLive must be used inside StaffLiveProvider');
  return context;
}
