"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, getStats, isExtractionEnabled, listRequests, transitionRequest } from "@/lib/client/api";
import { STATUSES, type Action, type Actor, type RequestDraft, type RequestItem, type Stats, type Status } from "@/lib/client/types";
import { DEFAULT_USER, loadStoredUser, saveStoredUser } from "@/lib/client/users";
import CreateRequestForm, { type AiDraft } from "./CreateRequestForm";
import ExtractPanel from "./ExtractPanel";
import RequestList from "./RequestList";
import StatsPanel from "./StatsPanel";
import ToastRegion, { type Toast } from "./ToastRegion";
import UserSwitcher from "./UserSwitcher";

const PAST_TENSE: Record<Action, string> = {
  submit: "submitted",
  approve: "approved",
  reject: "rejected",
  cancel: "cancelled",
};

export default function Dashboard() {
  const [actor, setActor] = useState<Actor>(DEFAULT_USER);
  const [hydrated, setHydrated] = useState(false);
  const [filter, setFilter] = useState<Status | "">("");
  const [items, setItems] = useState<RequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [devMode, setDevMode] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [statsKey, setStatsKey] = useState(0);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiDraft, setAiDraft] = useState<AiDraft | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastCounter = useRef(0);

  useEffect(() => {
    const stored = loadStoredUser();
    if (stored) setActor(stored);
    setHydrated(true);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (kind: Toast["kind"], message: string, code?: string) => {
      toastCounter.current += 1;
      const id = toastCounter.current;
      setToasts((current) => [...current, { id, kind, message, code }]);
      window.setTimeout(() => dismissToast(id), kind === "error" ? 10000 : 4000);
    },
    [dismissToast],
  );

  const notifyError = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError) notify("error", error.message, error.code);
      else notify("error", "Something went wrong. Try again.");
    },
    [notify],
  );

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    listRequests(actor, filter || undefined)
      .then((data) => {
        if (cancelled) return;
        setItems(data);
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLoadError(error instanceof ApiError ? error.message : "Could not load requests.");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [hydrated, actor, filter, reloadKey]);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    getStats(actor)
      .then((data) => {
        if (cancelled) return;
        setStats(data);
        setStatsError(null);
      })
      .catch(() => {
        if (!cancelled) setStatsError("Could not load the overview.");
      });
    return () => {
      cancelled = true;
    };
  }, [hydrated, actor, statsKey, reloadKey]);

  useEffect(() => {
    if (!hydrated || actor.role !== "Creator") {
      setAiEnabled(false);
      return;
    }
    let cancelled = false;
    isExtractionEnabled(actor)
      .then((enabled) => {
        if (!cancelled) setAiEnabled(enabled);
      })
      .catch(() => {
        if (!cancelled) setAiEnabled(false);
      });
    return () => {
      cancelled = true;
    };
  }, [hydrated, actor]);

  const reload = () => setReloadKey((n) => n + 1);

  function handleDraft(draft: RequestDraft) {
    setAiDraft((current) => ({ id: (current?.id ?? 0) + 1, draft }));
    notify("success", "Draft ready. Review it, then create the request.");
  }

  function switchUser(user: Actor) {
    setActor(user);
    saveStoredUser(user);
    setItems([]);
    setStats(null);
    setAiDraft(null);
  }

  async function handleAction(item: RequestItem, action: Action) {
    setPendingId(item.id);
    try {
      const updated = await transitionRequest(actor, item.id, action);
      setItems((current) =>
        current
          .map((r) => (r.id === updated.id ? updated : r))
          .filter((r) => filter === "" || r.status === filter),
      );
      notify("success", `"${updated.title}" ${PAST_TENSE[action]}.`);
      setStatsKey((n) => n + 1);
    } catch (error) {
      notifyError(error);
      // The list may be stale if the request moved or disappeared; refresh it.
      if (error instanceof ApiError && (error.code === "INVALID_TRANSITION" || error.code === "NOT_FOUND")) {
        reload();
      }
    } finally {
      setPendingId(null);
    }
  }

  function handleCreated(item: RequestItem) {
    notify("success", `"${item.title}" saved as a draft.`);
    if (filter === "" || filter === item.status) setItems((current) => [item, ...current]);
    setAiDraft(null);
    setStatsKey((n) => n + 1);
  }

  const canCreate = actor.role === "Creator" || devMode;

  return (
    <div className="shell">
      <header className="top">
        <h1>Approval desk</h1>
        <p className="lede">Draft a request, submit it, and a reviewer approves or rejects it.</p>
      </header>

      <ToastRegion toasts={toasts} onDismiss={dismissToast} />

      <StatsPanel stats={stats} error={statsError} />

      <div className="layout">
        <aside className="side">
          <section aria-labelledby="session-heading" className="panel">
            <h2 id="session-heading">Session</h2>
            <UserSwitcher actor={actor} onChange={switchUser} />
            <label className="check">
              <input type="checkbox" checked={devMode} onChange={(e) => setDevMode(e.target.checked)} />
              <span>
                Show every action
                <small>Try invalid actions to see the backend reject them. Reviewers also get the create form.</small>
              </span>
            </label>
          </section>

          {aiEnabled && canCreate ? <ExtractPanel actor={actor} onDraft={handleDraft} onError={(error) => notifyError(error)} /> : null}

          <section className="panel">
            {canCreate ? (
              <CreateRequestForm
                actor={actor}
                aiDraft={aiDraft}
                onCreated={handleCreated}
                onError={(error) => notifyError(error)}
              />
            ) : (
              <>
                <h2>New request</h2>
                <p className="hint">Reviewers can&apos;t create requests. Switch to a creator to draft one.</p>
              </>
            )}
          </section>
        </aside>

        <main className="main" aria-labelledby="list-heading">
          <div className="list-head">
            <h2 id="list-heading">Requests</h2>
            <div className="filters">
              <div className="field inline">
                <label htmlFor="status-filter">Status</label>
                <select
                  id="status-filter"
                  value={filter}
                  onChange={(e) => {
                    const value = e.target.value;
                    setFilter(STATUSES.find((s) => s === value) ?? "");
                  }}
                >
                  <option value="">All</option>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <button type="button" className="btn btn-outline" onClick={reload} disabled={loading}>
                Refresh
              </button>
            </div>
          </div>

          <div aria-busy={loading} className={loading && items.length > 0 ? "dim" : undefined}>
            {loadError ? (
              <div className="state state-error" role="alert">
                <p>{loadError}</p>
                <button type="button" className="btn btn-primary" onClick={reload}>
                  Try again
                </button>
              </div>
            ) : loading && items.length === 0 ? (
              <p className="state" role="status">
                Loading requests…
              </p>
            ) : items.length === 0 ? (
              <p className="state">
                {filter
                  ? `No ${filter} requests.`
                  : actor.role === "Creator"
                    ? "You have no requests yet. Create one to get started."
                    : "Nothing to review yet. Submitted requests appear here."}
              </p>
            ) : (
              <RequestList
                items={items}
                actor={actor}
                showAllActions={devMode}
                pendingId={pendingId}
                onAction={handleAction}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
