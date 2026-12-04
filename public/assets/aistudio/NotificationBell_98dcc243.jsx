import { useEffect, useId, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Info,
  RotateCcw,
} from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "../../lib/cn.js";

const INITIAL_SYSTEM_ALERTS = [
  {
    id: "alert-library-overdue",
    title: "Overdue library returns flagged",
    description:
      "Three issued textbook copies have exceeded the 14-day return window.",
    category: "Library",
    severity: "urgent",
    timestamp: "12 min ago",
    href: "/library",
    read: false,
  },
  {
    id: "alert-fees-reminders",
    title: "Term 3 fee arrears pending follow-up",
    description:
      "Eighteen student fee invoices are past due across Main and Westlands campuses.",
    category: "Finance",
    severity: "warning",
    timestamp: "38 min ago",
    href: "/fees",
    read: false,
  },
  {
    id: "alert-admissions-queue",
    title: "New admission applications awaiting review",
    description:
      "Four Grade 7 and Grade 8 learner applications were submitted this morning.",
    category: "Admissions",
    severity: "info",
    timestamp: "1 hr ago",
    href: "/admissions",
    read: false,
  },
  {
    id: "alert-attendance-register",
    title: "Afternoon register not yet finalized",
    description:
      "Grade 5 Central stream attendance submission is still open for today.",
    category: "Attendance",
    severity: "warning",
    timestamp: "2 hr ago",
    href: "/overview",
    read: false,
  },
  {
    id: "alert-audit-archive",
    title: "Monthly compliance log archived",
    description:
      "System activity and M-Pesa reconciliation records have been verified.",
    category: "System",
    severity: "info",
    timestamp: "Yesterday",
    href: "/audit-logs",
    read: true,
  },
];

const SEVERITY_META = {
  urgent: {
    Icon: AlertCircle,
    label: "Urgent",
    iconClass: "text-error",
  },
  warning: {
    Icon: AlertTriangle,
    label: "Attention",
    iconClass: "text-warning",
  },
  info: {
    Icon: Info,
    label: "Notice",
    iconClass: "text-info",
  },
};

export function NotificationBell({ initialAlerts = INITIAL_SYSTEM_ALERTS }) {
  const [alerts, setAlerts] = useState(() =>
    initialAlerts.map((alert) => ({ ...alert })),
  );
  const [isOpen, setIsOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState("all");
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const panelId = useId();
  const headingId = useId();

  const unreadCount = alerts.filter((alert) => !alert.read).length;
  const visibleAlerts =
    activeFilter === "unread" ? alerts.filter((alert) => !alert.read) : alerts;

  useEffect(() => {
    if (!isOpen) return undefined;

    const handlePointerDown = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const markAlertRead = (alertId) => {
    setAlerts((current) =>
      current.map((alert) =>
        alert.id === alertId ? { ...alert, read: true } : alert,
      ),
    );
  };

  const toggleAlertRead = (alertId) => {
    setAlerts((current) =>
      current.map((alert) =>
        alert.id === alertId ? { ...alert, read: !alert.read } : alert,
      ),
    );
  };

  const markAllAsRead = () => {
    setAlerts((current) => current.map((alert) => ({ ...alert, read: true })));
  };

  const triggerLabel =
    unreadCount > 0
      ? `System alerts (${unreadCount} unread)`
      : "System alerts (no unread alerts)";

  return (
    <div ref={containerRef} className="relative z-50 shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        aria-label={triggerLabel}
        onClick={() => setIsOpen((previous) => !previous)}
        className={cn(
          "relative grid size-10 cursor-pointer place-items-center rounded-xl border border-line bg-surface text-deep transition hover:border-forest/40 hover:text-forest focus-visible:ring-4 focus-visible:ring-mint focus-visible:outline-none",
          isOpen && "border-forest/50 text-forest",
        )}
      >
        <Bell aria-hidden="true" className="size-5" />
        {unreadCount > 0 ? (
          <span
            aria-hidden="true"
            className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-surface bg-accent px-1 text-[10px] font-bold leading-none text-on-accent tabular-nums"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null}
      </button>

      {isOpen ? (
        <div
          id={panelId}
          role="dialog"
          aria-labelledby={headingId}
          className="absolute right-0 top-full mt-2 w-[min(24rem,calc(100vw-1.5rem))] origin-top-right overflow-hidden rounded-2xl border border-line bg-surface text-deep shadow-xl"
        >
          <div className="flex items-center justify-between gap-3 border-b border-line-soft px-4 py-3.5">
            <div className="min-w-0">
              <h2
                id={headingId}
                className="text-sm font-semibold text-deep"
              >
                System alerts
              </h2>
              <p className="mt-0.5 text-xs text-muted tabular-nums">
                {unreadCount > 0
                  ? `${unreadCount} unread of ${alerts.length}`
                  : "All alerts read"}
              </p>
            </div>
            <button
              type="button"
              onClick={markAllAsRead}
              disabled={unreadCount === 0}
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-forest transition hover:bg-mint-soft focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45"
            >
              <CheckCheck aria-hidden="true" className="size-3.5" />
              Mark all read
            </button>
          </div>

          <div className="border-b border-line-soft px-4 py-2">
            <div
              role="tablist"
              aria-label="Filter system alerts"
              className="grid grid-cols-2 gap-1 rounded-lg bg-soft p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeFilter === "all"}
                onClick={() => setActiveFilter("all")}
                className={cn(
                  "min-h-8 rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none tabular-nums",
                  activeFilter === "all"
                    ? "bg-surface text-deep shadow-xs"
                    : "text-muted hover:text-deep",
                )}
              >
                All ({alerts.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeFilter === "unread"}
                onClick={() => setActiveFilter("unread")}
                className={cn(
                  "min-h-8 rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none tabular-nums",
                  activeFilter === "unread"
                    ? "bg-surface text-deep shadow-xs"
                    : "text-muted hover:text-deep",
                )}
              >
                Unread ({unreadCount})
              </button>
            </div>
          </div>

          {visibleAlerts.length > 0 ? (
            <ul className="max-h-[22rem] divide-y divide-line-soft overflow-y-auto">
              {visibleAlerts.map((alert) => {
                const severity =
                  SEVERITY_META[alert.severity] || SEVERITY_META.info;
                const SeverityIcon = severity.Icon;

                return (
                  <li
                    key={alert.id}
                    className={cn(
                      "px-4 py-3.5 transition-colors",
                      !alert.read ? "bg-mint-soft/60" : "bg-surface",
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 shrink-0">
                        <SeverityIcon
                          aria-hidden="true"
                          className={cn("size-4", severity.iconClass)}
                        />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-muted">
                          <span className="font-medium text-deep/80">
                            {alert.category}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{severity.label}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{alert.timestamp}</span>
                          {!alert.read ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-accent">
                                Unread
                              </span>
                            </>
                          ) : null}
                        </div>

                        <Link
                          to={alert.href}
                          onClick={() => {
                            markAlertRead(alert.id);
                            setIsOpen(false);
                          }}
                          className={cn(
                            "mt-1 block rounded-sm text-sm leading-snug hover:text-forest hover:underline focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none",
                            !alert.read
                              ? "font-semibold text-deep"
                              : "font-medium text-muted",
                          )}
                        >
                          {alert.title}
                        </Link>

                        <p className="mt-1 text-xs leading-relaxed text-muted">
                          {alert.description}
                        </p>

                        <div className="mt-2 flex items-center justify-end">
                          <button
                            type="button"
                            onClick={() => toggleAlertRead(alert.id)}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-forest transition hover:bg-mint/40 focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none"
                          >
                            {alert.read ? (
                              <>
                                <RotateCcw
                                  aria-hidden="true"
                                  className="size-3"
                                />
                                Mark as unread
                              </>
                            ) : (
                              <>
                                <Check aria-hidden="true" className="size-3.5" />
                                Mark as read
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="px-6 py-10 text-center">
              <BellOff
                aria-hidden="true"
                className="mx-auto size-7 text-muted"
              />
              <p className="mt-3 text-sm font-semibold text-deep">
                No unread alerts
              </p>
              <p className="mt-1 text-xs leading-5 text-muted">
                All system alerts have been reviewed.
              </p>
              <button
                type="button"
                onClick={() => setActiveFilter("all")}
                className="mt-4 inline-flex min-h-9 items-center justify-center rounded-lg border border-line bg-page px-3 py-1.5 text-xs font-semibold text-deep transition hover:border-forest/40 hover:text-forest focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none"
              >
                Show all alerts
              </button>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-line-soft bg-page/60 px-4 py-2.5">
            <Link
              to="/audit-logs"
              onClick={() => setIsOpen(false)}
              className="inline-flex min-h-9 items-center rounded-md px-1 text-xs font-semibold text-forest transition hover:text-forest-dark hover:underline focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none"
            >
              View audit trail
            </Link>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="inline-flex min-h-9 items-center rounded-lg px-2.5 py-1 text-xs font-medium text-muted transition hover:bg-soft hover:text-deep focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none"
            >
              Close
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
