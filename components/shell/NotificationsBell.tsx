"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { Bell, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { InboxNotification } from "@/types";
import { markAsRead, markAllAsRead } from "@/actions/notifications";
import { getAppByDbSlug } from "@/config/apps";
import { get_app_dot_style, get_app_pill_style } from "@/lib/app-theme";
import { resolve_notification_href } from "@/lib/resolve-notification-href";
import { useNotifyInboxRealtime } from "@/lib/use-notify-inbox-realtime";

export function NotificationsBell() {
  const [notifications, setNotifications] = useState<InboxNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const unreadCount = notifications.filter((n) => !n.read_at).length;

  const fetchNotifications = useCallback(async (uid: string) => {
    const supabase = createClient();

    // Single request: PostgREST returns count alongside the limited rows,
    // avoiding a second round-trip per refresh.
    const { data, count } = await supabase
      .schema("notify")
      .from("inbox")
      .select(
        "id, title, body, link_path, read_at, created_at, priority, app_slug, event_key, recipient_id_auth",
        { count: "exact" },
      )
      .eq("recipient_id_auth", uid)
      .order("created_at", { ascending: false })
      .limit(10);

    if (count !== null) setTotalCount(count);
    if (data) setNotifications(data as InboxNotification[]);
    setLoading(false);
  }, []);

  const refresh = useCallback(() => {
    if (!userId) return;
    return fetchNotifications(userId);
  }, [userId, fetchNotifications]);

  const handleRealtimeInsert = useCallback((row: InboxNotification) => {
    setNotifications((prev) => {
      if (prev.some((n) => n.id === row.id)) return prev;
      return [row, ...prev].slice(0, 10);
    });
    setTotalCount((prev) => prev + 1);
  }, []);

  const handleRealtimeUpdate = useCallback((row: InboxNotification) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === row.id ? { ...n, ...row } : n)),
    );
  }, []);

  useNotifyInboxRealtime({
    userId,
    channelName: "notify-inbox-bell",
    onRefresh: refresh,
    onInsert: handleRealtimeInsert,
    onUpdate: handleRealtimeUpdate,
  });

  useEffect(() => {
    const init = async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setUserId(user.id);
      await fetchNotifications(user.id);
    };
    init();
  }, [fetchNotifications]);

  useEffect(() => {
    if (open && userId) {
      void fetchNotifications(userId);
    }
  }, [open, userId, fetchNotifications]);

  useEffect(() => {
    const mouseHandler = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", mouseHandler);
    return () => document.removeEventListener("mousedown", mouseHandler);
  }, []);

  useEffect(() => {
    if (open && panelRef.current) {
      panelRef.current.focus();
    }
  }, [open]);

  const handleNotificationClick = async (notification: InboxNotification) => {
    if (!notification.read_at) {
      await markAsRead(notification.id);
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === notification.id
            ? { ...n, read_at: new Date().toISOString() }
            : n,
        ),
      );
    }
    const target = resolve_notification_href(notification);
    if (target) {
      router.push(target);
      setOpen(false);
    }
  };

  const handleMarkAllAsRead = async () => {
    await markAllAsRead();
    const now = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((n) => ({ ...n, read_at: n.read_at ?? now })),
    );
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "relative p-2 rounded-xl transition-colors text-slate-500 hover:text-[#02334C] hover:bg-white/80",
          open && "bg-white text-[#02334C] shadow-[0_1px_4px_rgba(2,51,76,0.08)]",
        )}
        aria-label="Notificaciones"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold text-white leading-none">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
      )}

      {open && (
        <div
          ref={panelRef}
          tabIndex={-1}
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
          className="absolute right-0 mt-2 w-[340px] rounded-2xl border border-[#02334C]/[0.09] bg-white/95 backdrop-blur-xl shadow-[0_18px_44px_-14px_rgba(2,51,76,0.22)] z-50 overflow-hidden outline-none"
        >
          <div className="flex items-center justify-between px-4 py-3 bg-gray-50 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <Bell className="h-3.5 w-3.5 text-gray-400" />
              <span className="text-sm font-semibold text-gray-700">
                Notificaciones
              </span>
              {unreadCount > 0 && (
                <span
                  className="inline-flex items-center justify-center h-4 min-w-4 px-1 rounded-full text-[10px] font-bold text-white"
                  style={{ backgroundColor: "var(--primary-blue)" }}
                >
                  {unreadCount}
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllAsRead}
                className="text-[11px] text-gray-400 hover:text-gray-600 transition-colors"
              >
                Marcar leídas
              </button>
            )}
          </div>

          <div className="max-h-[440px] overflow-y-auto divide-y divide-gray-100">
            {loading ? (
              <div className="flex items-center justify-center py-10">
                <span className="text-xs text-gray-400">Cargando...</span>
              </div>
            ) : notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 gap-3">
                <div className="p-3 rounded-full bg-gray-100">
                  <Bell className="h-5 w-5 text-gray-300" />
                </div>
                <span className="text-xs text-gray-400">
                  Sin notificaciones
                </span>
              </div>
            ) : (
              notifications.map((n) => {
                const originApp = getAppByDbSlug(n.app_slug);
                const isUnread = !n.read_at;
                return (
                  <button
                    key={n.id}
                    onClick={() => handleNotificationClick(n)}
                    className={cn(
                      "w-full text-left px-4 py-3 transition-colors hover:bg-gray-50 flex items-start gap-3",
                      isUnread && "bg-blue-50/40",
                    )}
                  >
                    <div
                      className="mt-1 flex-shrink-0 w-1 self-stretch rounded-full bg-gray-200"
                      style={
                        originApp
                          ? get_app_dot_style(originApp.brandColor)
                          : undefined
                      }
                    />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        {originApp ? (
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold border"
                            style={get_app_pill_style(originApp.brandColor)}
                          >
                            <originApp.icon className="h-2.5 w-2.5" />
                            {originApp.name}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-gray-100 text-gray-500 border border-gray-200">
                            {n.app_slug}
                          </span>
                        )}
                        <span className="text-[10px] text-gray-300 shrink-0">
                          {new Date(n.created_at).toLocaleString("es-VE", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>

                      <p
                        className={cn(
                          "text-xs leading-snug",
                          isUnread
                            ? "font-semibold text-gray-800"
                            : "font-medium text-gray-500",
                        )}
                      >
                        {n.title}
                      </p>

                      {n.body && (
                        <p className="text-[11px] text-gray-400 line-clamp-2 mt-0.5 leading-relaxed">
                          {n.body}
                        </p>
                      )}
                    </div>

                    {isUnread && (
                      <span
                        className={cn(
                          "mt-1.5 flex-shrink-0 h-1.5 w-1.5 rounded-full",
                          !originApp && "bg-blue-500",
                        )}
                        style={
                          originApp
                            ? get_app_dot_style(originApp.brandColor)
                            : undefined
                        }
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>

          {!loading && notifications.length > 0 && (
            <div className="border-t border-gray-100 bg-gray-50 px-4 py-2">
              <button
                onClick={() => {
                  router.push("/notifications");
                  setOpen(false);
                }}
                className="w-full flex items-center justify-center gap-2 text-xs text-gray-500 hover:text-gray-700 transition-colors py-1.5"
              >
                {totalCount > 10
                  ? `Ver ${totalCount} notificaciones`
                  : "Ver todas las notificaciones"}
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
