import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { api, getAll } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { Notification } from '../types/notification';
import { formatMeetingTime } from '../lib/timezone';
import { INQUIRIES_PATH, INQUIRIES_QUERY_KEY } from '../lib/inquiries';

async function fetchNotifications(): Promise<Notification[]> {
  return getAll('/notifications');
}

async function markRead(id: string): Promise<void> {
  await api.patch(`/notifications/${id}/read`);
}

async function markAllRead(): Promise<void> {
  await api.patch('/notifications/read-all');
}

async function deleteNotification(id: string): Promise<void> {
  await api.delete(`/notifications/${id}`);
}

function isChatNotification(notification: Notification) {
  const link = notification.link ?? '';
  const message = notification.message.toLowerCase();
  return /^\/chat\/(direct|group)\/[^/?#]+(?:[?#].*)?$/.test(link)
    || /^\/workspaces\/[^/?#]+\/chat(?:[?#].*)?$/.test(link)
    || message.includes('workspace chat')
    || message.startsWith('new message from ');
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [panelPosition, setPanelPosition] = useState({ top: 0, left: 12, width: 320, maxHeight: 400 });
  const [chatToast, setChatToast] = useState<Notification | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const seenIdsRef = useRef<Set<string> | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';

  useEffect(() => {
    if (!open) return;
    const positionPanel = () => {
      const anchor = containerRef.current?.getBoundingClientRect();
      if (!anchor) return;
      const width = Math.min(320, window.innerWidth - 24);
      const left = Math.max(12, Math.min(anchor.right - width, window.innerWidth - width - 12));
      const top = Math.min(anchor.bottom + 8, Math.max(12, window.innerHeight - 200));
      setPanelPosition({ top, left, width, maxHeight: Math.max(160, window.innerHeight - top - 12) });
    };
    const handleOutsidePointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!containerRef.current?.contains(target) && !panelRef.current?.contains(target)) setOpen(false);
    };
    positionPanel();
    document.addEventListener('pointerdown', handleOutsidePointer);
    window.addEventListener('resize', positionPanel);
    window.addEventListener('scroll', positionPanel, true);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointer);
      window.removeEventListener('resize', positionPanel);
      window.removeEventListener('scroll', positionPanel, true);
    };
  }, [open]);

  const { data: notifications, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: fetchNotifications,
    refetchInterval: 10000,
  });
  const visibleNotifications = useMemo(() => notifications?.filter((notification) =>
    !isAdmin || !isChatNotification(notification) || notification.recipientId === user?.userId,
  ), [notifications, isAdmin, user?.userId]);

  useEffect(() => {
    if (!notifications) return;
    if (seenIdsRef.current === null) {
      seenIdsRef.current = new Set(notifications.map((notification) => notification.id));
      return;
    }

    const seenIds = seenIdsRef.current;
    const incomingChatNotification = visibleNotifications?.find((notification) =>
      !seenIds.has(notification.id)
      && !notification.read
      && (notification.link?.includes('/chat') || /workspace chat/i.test(notification.message))
      && notification.link !== window.location.pathname + window.location.search,
    );
    notifications.forEach((notification) => seenIds.add(notification.id));
    if (incomingChatNotification) setChatToast(incomingChatNotification);
  }, [notifications, visibleNotifications, user?.userId]);

  useEffect(() => {
    if (!chatToast) return;
    const timeout = window.setTimeout(() => setChatToast(null), 7000);
    return () => window.clearTimeout(timeout);
  }, [chatToast]);

  const markReadMutation = useMutation({
    meta: { silent: true },
    mutationFn: markRead,
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['notifications'] });
      const previous = queryClient.getQueryData<Notification[]>(['notifications']);
      queryClient.setQueryData<Notification[]>(['notifications'], (current) =>
        current?.map((notification) => notification.id === id ? { ...notification, read: true } : notification),
      );
      return { previous };
    },
    onError: (_error, _id, context) => {
      if (context?.previous) queryClient.setQueryData(['notifications'], context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllReadMutation = useMutation({
    meta: { silent: true },
    mutationFn: markAllRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteNotification,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  // Admin sees one grouped item per event and a badge for agency-wide unread activity.
  const unreadCount = visibleNotifications?.filter((n) => !n.read && (isAdmin || n.recipientId === user?.userId)).length ?? 0;

  function handleClick(notification: Notification) {
    markNotificationRead(notification);
    const destination = notificationDestination(notification);
    if (destination) navigate(destination);
  }

  function markNotificationRead(notification: Notification) {
    if (!notification.read) {
      markReadMutation.mutate(notification.id);
    }
    if (notification.link?.split('?')[0] === INQUIRIES_PATH) {
      void queryClient.invalidateQueries({ queryKey: INQUIRIES_QUERY_KEY });
    }
  }

  function notificationDestination(notification: Notification): string | null {
    if (notification.meetingId && notification.workspaceId) {
      return `/workspaces/${notification.workspaceId}/meetings?meetingId=${notification.meetingId}`;
    }
    const link = notification.link?.trim();
    if (!link || !link.startsWith('/') || link.startsWith('//')) return null;
    const workspaceChat = link.match(/^\/workspaces\/([^/?#]+)\/chat(?:[?#]|$)/);
    if (workspaceChat) return `/chat/group/${workspaceChat[1]}`;
    // Older chat notifications were persisted with only `/workspaces/{id}`.
    // Keep these usable by routing them straight to that workspace's group chat.
    const legacyWorkspaceChat = link.match(/^\/workspaces\/([^/?#]+)\/?(?:[?#].*)?$/);
    if (
      legacyWorkspaceChat
      && /workspace chat|mentioned in the workspace chat/i.test(notification.message)
    ) {
      return `/chat/group/${legacyWorkspaceChat[1]}`;
    }
    return link;
  }

  function toggleNotifications() {
    const shouldOpen = !open;
    setOpen(shouldOpen);
    if (shouldOpen) void refetch();
  }

  return (
    <>
      {chatToast && createPortal(
        <AnimatePresence>
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} role="status" aria-live="polite" className="fixed right-4 top-4 z-[10000] w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-lg border border-gray-200 bg-white shadow-xl sm:right-6 sm:top-6">
            <div className="flex items-start gap-3 p-4">
              <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gray-100 text-gray-700" aria-hidden="true">
                <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor"><path d="M7 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm6.5-.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM1.5 15.2c0-2.1 2.5-3.7 5.5-3.7s5.5 1.6 5.5 3.7v1.3h-11v-1.3Zm11.8-3.5c2.8.1 5.2 1.5 5.2 3.5v1.3h-4.5v-1.3c0-1.3-.5-2.5-1.5-3.5h.8Z" /></svg>
              </span>
              <button type="button" onClick={() => { setChatToast(null); handleClick(chatToast); }} className="min-w-0 flex-1 text-left">
                <span className="block text-sm font-semibold text-gray-900">New workspace message</span>
                <span className="mt-1 block text-sm text-gray-600">{chatToast.message}</span>
                <span className="mt-2 block text-xs font-medium text-gray-500">Open conversation</span>
              </button>
              <button type="button" onClick={() => setChatToast(null)} aria-label="Dismiss message notification" className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700">×</button>
            </div>
            <div className="h-0.5 bg-gray-100"><motion.div initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: 7, ease: 'linear' }} className="h-full origin-left bg-gray-400" /></div>
          </motion.div>
        </AnimatePresence>,
        document.body,
      )}
      <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={toggleNotifications}
        className="relative rounded-md border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-100"
        aria-label="Notifications"
        aria-expanded={open}
      >
        🔔
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-medium text-white">
            {unreadCount}
          </span>
        )}
      </button>

      {open && createPortal(
        <div ref={panelRef} role="dialog" aria-label="Notifications" style={{ top: panelPosition.top, left: panelPosition.left, width: panelPosition.width, maxHeight: panelPosition.maxHeight }}
          className="fixed z-[120] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-gray-100 px-3 py-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Notifications</span>
            <div className="flex items-center gap-3">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => markAllReadMutation.mutate()}
                  className="text-xs text-gray-500 hover:text-gray-900"
                >
                  Mark all read
                </button>
              )}
              <button type="button" onClick={() => setOpen(false)} aria-label="Close notifications" className="rounded px-1 text-lg leading-none text-gray-400 hover:bg-gray-100 hover:text-gray-700">×</button>
            </div>
          </div>
          <div className="overflow-y-auto" style={{ maxHeight: Math.max(96, panelPosition.maxHeight - 48) }}>
            {(!visibleNotifications || visibleNotifications.length === 0) && (
              <p className="px-3 py-4 text-sm text-gray-500">No notifications yet.</p>
            )}
            {visibleNotifications?.map((n) => {
              const destination = notificationDestination(n);
              const content = (
                <div className="flex items-start gap-2">
                  {!n.read && <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />}
                  <div>
                    <p>{n.message}</p>
                    {n.relatedScheduledAt && n.relatedTimezone && (
                      <p className="mt-0.5 text-xs text-gray-500">
                        {(() => {
                          const { converted, original } = formatMeetingTime(n.relatedScheduledAt!, n.relatedTimezone!);
                          return converted ?? original;
                        })()}
                      </p>
                    )}
                    {isAdmin && <p className="mt-0.5 text-xs text-gray-400">For: {n.recipientName}</p>}
                    <p className="mt-0.5 text-xs text-gray-400">{new Date(n.createdAt).toLocaleString()}</p>
                  </div>
                </div>
              );
              return (
              <div
                key={n.id}
                className={`group relative block w-full border-b border-gray-50 last:border-0 hover:bg-gray-50 ${
                  n.read ? 'text-gray-500' : 'font-medium text-gray-900'
                }`}
              >
                {destination ? (
                  <Link to={destination} onClick={() => { markNotificationRead(n); setOpen(false); }} className="block w-full px-3 py-2 pr-7 text-left text-sm">
                    {content}
                  </Link>
                ) : (
                  <button type="button" onClick={() => { markNotificationRead(n); setOpen(false); }} className="block w-full px-3 py-2 pr-7 text-left text-sm">
                    {content}
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteMutation.mutate(n.id);
                  }}
                  aria-label="Delete notification"
                  className="absolute right-1.5 top-1.5 rounded-sm px-1 text-xs text-gray-400 opacity-0 hover:bg-gray-200 hover:text-gray-700 group-hover:opacity-100"
                >
                  ×
                </button>
              </div>
              );
            })}
          </div>
        </div>,
        document.body,
      )}
      </div>
    </>
  );
}
