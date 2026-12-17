import { CATEGORIES, PRIORITIES, STATUSES, type Stats } from "@/lib/client/types";
import { formatDate } from "@/lib/client/format";

interface Props {
  stats: Stats | null;
  error: string | null;
}

function Bars({ label, counts }: { label: string; counts: [string, number][] }) {
  const max = Math.max(1, ...counts.map(([, n]) => n));
  return (
    <div className="bars">
      <h3>{label}</h3>
      <ul>
        {counts.map(([name, n]) => (
          <li key={name}>
            <span className="bar-label">{name}</span>
            <span className="bar-track" aria-hidden="true">
              <span className="bar-fill" style={{ width: `${(n / max) * 100}%` }} />
            </span>
            <span className="bar-count">{n}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const VERB: Record<string, string> = {
  create: "created",
  submit: "submitted",
  approve: "approved",
  reject: "rejected",
  cancel: "cancelled",
};

export default function StatsPanel({ stats, error }: Props) {
  if (error) {
    return (
      <section className="panel stats" aria-label="Overview">
        <p className="hint" role="status">
          {error}
        </p>
      </section>
    );
  }
  return (
    <section className="panel stats" aria-label="Overview" aria-busy={stats === null}>
      <h2>Overview</h2>
      <ul className="stat-cards">
        {STATUSES.map((status) => (
          <li key={status} className="stat-card" data-status={status}>
            <span className="stat-number">{stats ? stats.byStatus[status] : "–"}</span>
            <span className="stat-label">{status}</span>
          </li>
        ))}
      </ul>
      {stats && stats.total > 0 ? (
        <div className="stat-grid">
          <Bars label="By category" counts={CATEGORIES.map((c) => [c, stats.byCategory[c]])} />
          <Bars label="By priority" counts={PRIORITIES.map((p) => [p, stats.byPriority[p]])} />
          <div className="recent">
            <h3>Recent activity</h3>
            <ol>
              {stats.recent.slice(0, 5).map((event, index) => (
                <li key={`${event.requestId}-${event.at}-${index}`}>
                  <strong>{event.by}</strong> {VERB[event.action] ?? event.action} <em>{event.title}</em>
                  <time dateTime={event.at}>{formatDate(event.at)}</time>
                </li>
              ))}
            </ol>
          </div>
        </div>
      ) : stats ? (
        <p className="hint">No requests yet. Numbers appear here as requests are created.</p>
      ) : null}
    </section>
  );
}
