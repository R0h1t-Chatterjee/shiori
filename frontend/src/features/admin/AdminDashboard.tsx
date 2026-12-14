import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent, PointerEvent, ReactNode } from "react";
import { useNavigate } from "react-router";
import { publicAuthError } from "../auth/auth.service";
import {
  admin,
  type AdminAuditEvent,
  type AdminCategory,
  type AdminInvitation,
  type AdminSession,
} from "./admin.service";
import CellContributionChart, { type ContributionMetric } from "./CellContributionChart";
import "./admin-dashboard.css";

type DashboardPage = "overview" | "administrators" | "security" | "audit";
type WidgetId = "activity" | "directory" | "security" | "recent";

const pages: Array<{ id: DashboardPage; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "administrators", label: "Administrators" },
  { id: "security", label: "Security" },
  { id: "audit", label: "Audit log" },
];

const defaultWidgetOrder: WidgetId[] = ["security", "activity", "directory", "recent"];
const widgetLabels: Record<WidgetId, string> = {
  activity: "Security activity",
  directory: "Administrator directory",
  security: "Session security",
  recent: "Recent events",
};

function displayTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unavailable" : date.toLocaleString();
}

function readWidgetOrder(accountId: string): WidgetId[] {
  if (typeof window === "undefined") return defaultWidgetOrder;
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem("shiori.admin.dashboard.layout.v1." + accountId) ?? "null");
    if (!Array.isArray(saved)) return defaultWidgetOrder;
    const order = [...new Set(saved.filter((item): item is WidgetId => defaultWidgetOrder.includes(item as WidgetId)))];
    return [...order, ...defaultWidgetOrder.filter((item) => !order.includes(item))];
  } catch {
    return defaultWidgetOrder;
  }
}

function buildActivity(metrics: AdminAuditEvent[]): { labels: string[]; items: ContributionMetric[] } {
  const dates: Date[] = [];
  const now = new Date();
  for (let offset = 13; offset >= 0; offset -= 1) {
    dates.push(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset)));
  }
  const labels = dates.map((date) =>
    date.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" }),
  );
  const dateIndexes = new Map(dates.map((date, index) => [date.toISOString().slice(0, 10), index]));
  const all = dates.map(() => 0);
  const authentication = dates.map(() => 0);
  const administration = dates.map(() => 0);

  for (const entry of metrics) {
    const index = dateIndexes.get(entry.occurredAt.slice(0, 10));
    if (index === undefined) continue;
    all[index] = (all[index] ?? 0) + 1;
    if (/^(LOGIN_|MFA_|REAUTH_|RECOVERY_|ENROLLMENT_)/.test(entry.event)) authentication[index] = (authentication[index] ?? 0) + 1;
    if (/^(ACCOUNT_|INVITATION_)/.test(entry.event) || entry.event === "INITIAL_BOOTSTRAP") administration[index] = (administration[index] ?? 0) + 1;
  }

  const sum = (values: number[]) => String(values.reduce((total, value) => total + value, 0));
  return {
    labels,
    items: [
      { key: "all", label: "All events", values: all, summary: sum(all) },
      { key: "auth", label: "Authentication", values: authentication, summary: sum(authentication) },
      { key: "admin", label: "Admin changes", values: administration, summary: sum(administration) },
    ],
  };
}

function eventName(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function EmptyDirectory() {
  return (
    <div className="admin-directory-empty">
      <span className="admin-directory-mark" aria-hidden="true">—</span>
      <h3>Administrator list unavailable</h3>
      <p>The current admin service can create invitations, but it does not provide a list of existing administrators yet.</p>
    </div>
  );
}

interface AdminDashboardProps {
  session: AdminSession;
  capabilities: string[];
}

export default function AdminDashboard({ session, capabilities }: AdminDashboardProps) {
  const navigate = useNavigate();
  const [page, setPage] = useState<DashboardPage>("overview");
  const [auditEvents, setAuditEvents] = useState<AdminAuditEvent[]>([]);
  const [auditState, setAuditState] = useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [category, setCategory] = useState<AdminCategory>("MODERATOR");
  const [invitation, setInvitation] = useState<AdminInvitation | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [widgetOrder, setWidgetOrder] = useState<WidgetId[]>(() => readWidgetOrder(session.accountId));
  const [draggingWidget, setDraggingWidget] = useState<WidgetId | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const action = useRef<AbortController | null>(null);
  const auditRequest = useRef<AbortController | null>(null);
  const pointerDrag = useRef<{ id: WidgetId; pointerId: number; over: WidgetId | null } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    auditRequest.current = controller;
    setAuditState("loading");
    void admin.audit(controller.signal).then((entries) => {
      if (controller.signal.aborted) return;
      setAuditEvents(entries);
      setAuditState("ready");
    }).catch((reason: unknown) => {
      if (controller.signal.aborted) return;
      setAuditEvents([]);
      setAuditState("error");
      setError(publicAuthError(reason));
    });
    return () => {
      controller.abort();
      if (auditRequest.current === controller) auditRequest.current = null;
    };
  }, [session.accountId]);

  useEffect(() => () => {
    action.current?.abort();
    auditRequest.current?.abort();
  }, []);

  function refreshAudit() {
    auditRequest.current?.abort();
    const controller = new AbortController();
    auditRequest.current = controller;
    setAuditState("loading");
    void admin.audit(controller.signal).then((entries) => {
      if (controller.signal.aborted) return;
      setAuditEvents(entries);
      setAuditState("ready");
      setError("");
    }).catch((reason: unknown) => {
      if (controller.signal.aborted) return;
      setAuditState("error");
      setError(publicAuthError(reason));
    });
  }

  async function run(task: (signal: AbortSignal) => Promise<void>) {
    if (action.current) return;
    const controller = new AbortController();
    action.current = controller;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await task(controller.signal);
    } catch (reason) {
      if (!controller.signal.aborted) setError(publicAuthError(reason));
    } finally {
      if (action.current === controller) {
        action.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
  }

  function reorder(from: WidgetId, to: WidgetId) {
    if (from === to) return;
    const next = [...widgetOrder];
    const fromIndex = next.indexOf(from);
    const toIndex = next.indexOf(to);
    if (fromIndex < 0 || toIndex < 0) return;
    next.splice(fromIndex, 1);
    next.splice(toIndex, 0, from);
    setWidgetOrder(next);
    setAnnouncement(widgetLabels[from] + " moved to position " + (toIndex + 1) + " of " + next.length + ".");
    try {
      window.localStorage.setItem("shiori.admin.dashboard.layout.v1." + session.accountId, JSON.stringify(next));
    } catch {
      setNotice("This browser could not save your card arrangement.");
    }
  }

  function moveWithKeyboard(event: KeyboardEvent<HTMLButtonElement>, id: WidgetId) {
    if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    event.preventDefault();
    const index = widgetOrder.indexOf(id);
    const nextIndex = Math.max(0, Math.min(widgetOrder.length - 1, index + (event.key === "ArrowUp" ? -1 : 1)));
    const target = widgetOrder[nextIndex];
    if (target) reorder(id, target);
  }

  function beginPointerMove(event: PointerEvent<HTMLButtonElement>, id: WidgetId) {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerDrag.current = { id, pointerId: event.pointerId, over: null };
    setDraggingWidget(id);
  }

  function movePointer(event: PointerEvent<HTMLButtonElement>) {
    const drag = pointerDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-widget-id]");
    const targetId = target?.dataset.widgetId as WidgetId | undefined;
    if (targetId && defaultWidgetOrder.includes(targetId) && targetId !== drag.over) {
      drag.over = targetId;
      reorder(drag.id, targetId);
    }
  }

  async function createInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(async (signal) => {
      const result = await admin.provision(category, displayName.trim(), signal);
      signal.throwIfAborted();
      setInvitation(result);
      setDisplayName("");
      setNotice("Invitation created. Copy the token and deliver it through an approved private channel.");
      refreshAudit();
    });
  }

  const activity = buildActivity(auditEvents);

  function widgetBody(id: WidgetId): ReactNode {
    if (id === "activity") {
      if (auditState === "loading") return <p className="admin-dashboard-muted">Loading the security audit feed…</p>;
      if (auditState === "error") return <p className="admin-dashboard-muted">The security audit feed could not be loaded.</p>;
      if (auditEvents.length === 0) return <p className="admin-dashboard-muted">No audit entries were returned.</p>;
      return (
        <CellContributionChart
          metrics={activity.items}
          labels={activity.labels}
          title="Security activity"
          caption="Last 14 days · counted within the latest 100 audit entries"
        />
      );
    }
    if (id === "directory") {
      return (
        <>
          <p className="admin-dashboard-muted">Administrator accounts cannot be listed yet.</p>
          <button className="admin-dashboard-text-action" type="button" onClick={() => setPage("administrators")}>
            Open administrator management
          </button>
        </>
      );
    }
    if (id === "security") {
      return (
        <>
          <p className="admin-dashboard-status"><span aria-hidden="true" /> Server-verified session</p>
          <dl className="admin-dashboard-facts">
            <div><dt>Administrator</dt><dd>{session.displayName}</dd></div>
            <div><dt>Role</dt><dd>Super Admin</dd></div>
            <div><dt>Session expires</dt><dd>{displayTime(session.expiresAt)}</dd></div>
          </dl>
        </>
      );
    }
    if (auditState === "loading") return <p className="admin-dashboard-muted">Loading recent events…</p>;
    if (auditState === "error") return <p className="admin-dashboard-muted">Recent events could not be loaded.</p>;
    return auditEvents.length === 0 ? (
      <p className="admin-dashboard-muted">No audit entries to show.</p>
    ) : (
      <ul className="admin-recent-list">
        {auditEvents.slice(0, 5).map((entry) => (
          <li key={entry.id}>
            <span className="admin-event-dot" aria-hidden="true" />
            <span><strong>{eventName(entry.event)}</strong><small>{displayTime(entry.occurredAt)}</small></span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="admin-dashboard" data-role="super-admin">
      <header className="admin-dashboard-topbar">
        <a className="admin-dashboard-brand" href="/" aria-label="SHIORI home">
          <span aria-hidden="true">栞</span>
          <span>SHIORI</span>
          <small>Super Admin</small>
        </a>
        <nav className="admin-dashboard-nav" aria-label="Dashboard sections">
          {pages.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={page === item.id ? "page" : undefined}
              onClick={() => setPage(item.id)}
            >
              {item.label}
              {item.id === "audit" && auditState === "ready" && <span className="admin-nav-count">{auditEvents.length}</span>}
            </button>
          ))}
        </nav>
        <div className="admin-dashboard-account">
          <span className="admin-account-avatar" aria-hidden="true">{session.displayName.slice(0, 1).toUpperCase()}</span>
          <span>{session.displayName}</span>
          <button
            type="button"
            className="admin-signout"
            disabled={busy}
            onClick={() => void run(async (signal) => {
              await admin.logout(signal);
              signal.throwIfAborted();
              navigate("/admin/login", { replace: true });
            })}
          >
            Logout
          </button>
        </div>
      </header>

      <main className="admin-dashboard-content">
          <header className="admin-page-heading">
            <div>
              <p className="admin-page-eyebrow">ADMIN · Super Admin</p>
              <h1>{page === "overview" ? "Overview" : pages.find((item) => item.id === page)?.label}</h1>
              <p>{page === "overview" ? "Administrator access and security activity." : page === "administrators" ? "Provision and review administrator access." : page === "security" ? "Review your active identity and recovery controls." : "Recent security events returned by the server."}</p>
            </div>
            <span className="admin-live-badge"><i aria-hidden="true" /> Server session verified</span>
          </header>

          {error && <p className="admin-dashboard-alert" role="alert">{error}</p>}
          {notice && <p className="admin-dashboard-notice" role="status">{notice}</p>}
          <p className="admin-dashboard-sr" aria-live="polite">{announcement}</p>

          {page === "overview" && (
            <>
              <section className="admin-summary-grid" aria-label="Current administrative session">
                <article className="admin-summary-card"><span>Audit records loaded</span><strong>{auditState === "ready" ? auditEvents.length : "—"}</strong><small>Maximum 100 recent entries</small></article>
                <article className="admin-summary-card"><span>Event types</span><strong>{auditState === "ready" ? new Set(auditEvents.map((entry) => entry.event)).size : "—"}</strong><small>In the returned audit feed</small></article>
                <article className="admin-summary-card"><span>Current role</span><strong>Super Admin</strong><small>Authenticator verified</small></article>
                <article className="admin-summary-card"><span>MFA verified</span><strong>{new Date(session.mfaAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</strong><small>{new Date(session.mfaAt).toLocaleDateString()}</small></article>
              </section>

              <section className="admin-widget-grid" aria-label="Dashboard cards">
                {widgetOrder.map((id) => (
                  <article
                    key={id}
                    data-widget-id={id}
                    className={"admin-dashboard-card admin-widget admin-widget-" + id + (draggingWidget === id ? " is-dragging" : "")}
                  >
                    <header className="admin-widget-header">
                      <div><h2>{widgetLabels[id]}</h2><p>{id === "activity" ? "A view of verified audit activity" : id === "directory" ? "Account inventory and actions" : id === "security" ? "Your current administrator session" : "Latest server-recorded changes"}</p></div>
                      <button
                        type="button"
                        className="admin-widget-handle"
                        aria-label={"Move " + widgetLabels[id] + " card. Hold and drag, or use Alt plus arrow keys."}
                        onKeyDown={(event) => moveWithKeyboard(event, id)}
                        onPointerDown={(event) => beginPointerMove(event, id)}
                        onPointerMove={movePointer}
                        onPointerUp={(event) => {
                          if (pointerDrag.current?.pointerId === event.pointerId) {
                            pointerDrag.current = null;
                            setDraggingWidget(null);
                          }
                        }}
                        onPointerCancel={() => { pointerDrag.current = null; setDraggingWidget(null); }}
                      >
                        <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="7" cy="5" r="1"/><circle cx="13" cy="5" r="1"/><circle cx="7" cy="10" r="1"/><circle cx="13" cy="10" r="1"/><circle cx="7" cy="15" r="1"/><circle cx="13" cy="15" r="1"/></svg>
                      </button>
                    </header>
                    <div className="admin-widget-body">{widgetBody(id)}</div>
                  </article>
                ))}
              </section>
            </>
          )}

          {page === "administrators" && (
            <section className="admin-management-grid">
              <article className="admin-dashboard-card admin-directory-card">
                <header className="admin-widget-header"><div><h2>Administrator directory</h2><p>Administrator records and account actions</p></div></header>
                <EmptyDirectory />
              </article>
              <article className="admin-dashboard-card admin-provision-card">
                <header className="admin-widget-header"><div><h2>Invite an administrator</h2><p>Creates a private, time-limited enrollment invitation.</p></div></header>
                <form className="admin-dashboard-form" onSubmit={(event) => void createInvitation(event)}>
                  <label>Display name<input maxLength={100} value={displayName} onChange={(event) => setDisplayName(event.currentTarget.value)} required /></label>
                  <label>Role<select value={category} onChange={(event) => setCategory(event.currentTarget.value as AdminCategory)}><option value="MODERATOR">Moderator</option><option value="SUPER_ADMIN">Super Admin</option></select></label>
                  <button type="submit" className="admin-primary-button" disabled={busy}>{busy ? "Creating invitation…" : "Create invitation"}</button>
                </form>
                {invitation && <div className="admin-invitation-result" role="status">
                  <h3>Invitation created</h3>
                  <dl><div><dt>Administrator ID</dt><dd><code>{invitation.administratorId}</code></dd></div><div><dt>Expires</dt><dd>{displayTime(invitation.expiresAt)}</dd></div></dl>
                  <label>One-time token<input readOnly value={invitation.invitationToken} onFocus={(event) => event.currentTarget.select()} /></label>
                  <p>Deliver this token through an approved private channel. It is not sent by email.</p>
                  <button type="button" className="admin-secondary-button" onClick={() => setInvitation(null)}>Dismiss token</button>
                </div>}
              </article>
            </section>
          )}

          {page === "security" && (
            <section className="admin-security-grid">
              <article className="admin-dashboard-card">
                <header className="admin-widget-header"><div><h2>Active administrator session</h2><p>Identity details confirmed by the server</p></div></header>
                <dl className="admin-session-details">
                  <div><dt>Name</dt><dd>{session.displayName}</dd></div>
                  <div><dt>Administrator ID</dt><dd><code>{session.administratorId}</code></dd></div>
                  <div><dt>Role</dt><dd>Super Admin</dd></div>
                  <div><dt>Authenticator verified</dt><dd>{displayTime(session.mfaAt)}</dd></div>
                  <div><dt>Session expires</dt><dd>{displayTime(session.expiresAt)}</dd></div>
                </dl>
                <h3 className="admin-subheading">Authorized capabilities</h3>
                <ul className="admin-capability-list">{capabilities.map((item) => <li key={item}>{eventName(item)}</li>)}</ul>
              </article>
              <article className="admin-dashboard-card">
                <header className="admin-widget-header"><div><h2>Recovery codes</h2><p>Generate a replacement set after recent authenticator verification.</p></div></header>
                <form className="admin-dashboard-form" onSubmit={(event) => {
                  event.preventDefault();
                  void run(async (signal) => {
                    await admin.reauthenticate(password, code, signal);
                    signal.throwIfAborted();
                    setPassword("");
                    setCode("");
                    setNotice("Identity reverified by the server.");
                  });
                }}>
                  <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.currentTarget.value)} required /></label>
                  <label>Fresh authenticator code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.currentTarget.value.replace(/[^0-9]/g, "").slice(0, 6))} required /></label>
                  <button type="submit" className="admin-secondary-button" disabled={busy}>Verify identity</button>
                </form>
                <button type="button" className="admin-primary-button" disabled={busy} onClick={() => void run(async (signal) => {
                  const generated = await admin.recoveryCodes(signal);
                  signal.throwIfAborted();
                  setRecoveryCodes(generated);
                  setNotice("New recovery codes are shown once. Save them privately.");
                  refreshAudit();
                })}>{busy ? "Working…" : "Generate replacement codes"}</button>
                {recoveryCodes.length > 0 && <div className="admin-recovery-result" role="status"><pre aria-label="One-time recovery codes">{recoveryCodes.join("\n")}</pre><button type="button" className="admin-secondary-button" onClick={() => setRecoveryCodes([])}>Dismiss codes</button></div>}
              </article>
            </section>
          )}

          {page === "audit" && (
            <section className="admin-dashboard-card admin-audit-card">
              <header className="admin-widget-header"><div><h2>Security audit</h2><p>The server returns up to 100 recent records.</p></div><button type="button" className="admin-secondary-button" disabled={auditState === "loading"} onClick={refreshAudit}>Refresh</button></header>
              {auditState === "loading" ? <p className="admin-dashboard-muted">Loading security events…</p> : auditState === "error" ? <p className="admin-dashboard-muted">The audit feed is unavailable. Use refresh to try again.</p> : auditEvents.length === 0 ? <p className="admin-dashboard-muted">No audit events were returned.</p> : (
                <div className="admin-audit-table-wrap"><table className="admin-audit-table"><thead><tr><th scope="col">Event</th><th scope="col">Actor</th><th scope="col">Target</th><th scope="col">Time</th></tr></thead><tbody>{auditEvents.map((entry) => <tr key={entry.id}><td><span className="admin-audit-event">{eventName(entry.event)}</span></td><td><code>{entry.actorId ?? "System"}</code></td><td><code>{entry.targetId ?? "—"}</code></td><td>{displayTime(entry.occurredAt)}</td></tr>)}</tbody></table></div>
              )}
            </section>
          )}

          <footer className="admin-dashboard-footer"><span>SHIORI 栞 · ADMIN</span><span>Session authority remains with the server.</span></footer>
      </main>
    </div>
  );
}
