import { useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { Link } from "react-router-dom";

export default function NotificationPanel() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);

  useEffect(() => {
    function loadNotifs() {
      try {
        const stored = JSON.parse(localStorage.getItem("careerNotifications") || "[]");
        setItems(Array.isArray(stored) ? stored : []);
      } catch {
        setItems([]);
      }
    }
    loadNotifs();
    window.addEventListener("storage", loadNotifs);
    return () => window.removeEventListener("storage", loadNotifs);
  }, []);

  const unreadCount = items.filter((n) => !n.read).length;

  function markAllRead() {
    const updated = items.map((n) => ({ ...n, read: true }));
    setItems(updated);
    localStorage.setItem("careerNotifications", JSON.stringify(updated));
  }

  return (
    <div style={{ position: "relative" }}>
      <button
        type="button"
        className="cp-icon-btn"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Toggle notifications panel"
        title="Notifications"
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="cp-notif-dot">{unreadCount > 9 ? "9+" : unreadCount}</span>
        )}
      </button>

      {open && (
        <div
          className="cp-card"
          style={{
            position: "absolute",
            right: 0,
            top: "46px",
            width: "310px",
            maxWidth: "calc(100vw - 24px)",
            zIndex: 70,
            padding: "14px",
            boxShadow: "var(--cp-shadow)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
            <strong style={{ fontSize: "14px" }}>Notifications</strong>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "var(--cp-cyan)",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <CheckCheck size={13} /> Mark read
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <p style={{ margin: "8px 0", fontSize: "13px", color: "var(--cp-text-secondary)" }}>
              No new notifications. Keep completing missions to level up!
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "220px", overflowY: "auto" }}>
              {items.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  style={{
                    padding: "8px 10px",
                    borderRadius: "10px",
                    background: "var(--cp-surface-2)",
                    border: "1px solid var(--cp-border)",
                    fontSize: "12.5px",
                  }}
                >
                  <div style={{ color: "var(--cp-text)" }}>{item.message}</div>
                  <small style={{ color: "var(--cp-text-muted)" }}>{item.date}</small>
                </div>
              ))}
            </div>
          )}

          <div style={{ marginTop: "10px", paddingTop: "8px", borderTop: "1px solid var(--cp-border)", textAlign: "right" }}>
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              style={{ fontSize: "12.5px", fontWeight: 600, color: "var(--cp-cyan)", textDecoration: "none" }}
            >
              View all notifications →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
