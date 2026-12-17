import { ACTION_LABELS, availableActions } from "@/lib/client/actions";
import { formatDate } from "@/lib/client/format";
import { ACTIONS, type Action, type Actor, type HistoryEntry, type RequestItem } from "@/lib/client/types";
import StatusBadge from "./StatusBadge";

interface Props {
  items: RequestItem[];
  actor: Actor;
  showAllActions: boolean;
  pendingId: string | null;
  onAction: (item: RequestItem, action: Action) => void;
}

const DANGEROUS: readonly Action[] = ["reject", "cancel"];

const VERB: Record<HistoryEntry["action"], string> = {
  create: "created",
  submit: "submitted",
  approve: "approved",
  reject: "rejected",
  cancel: "cancelled",
};

function History({ entries }: { entries: HistoryEntry[] }) {
  return (
    <details className="history">
      <summary>Activity ({entries.length})</summary>
      <ol>
        {entries.map((entry, index) => (
          <li key={`${entry.at}-${index}`}>
            <strong>{entry.by}</strong> {VERB[entry.action]} <span className="history-to">{entry.from ? `${entry.from} → ${entry.to}` : entry.to}</span>
            <time dateTime={entry.at}>{formatDate(entry.at)}</time>
          </li>
        ))}
      </ol>
    </details>
  );
}

export default function RequestList({ items, actor, showAllActions, pendingId, onAction }: Props) {
  return (
    <ul className="cards">
      {items.map((item) => {
        const actions = showAllActions ? [...ACTIONS] : availableActions(actor.role, item.status);
        const created = formatDate(item.createdAt);
        const busy = pendingId === item.id;
        return (
          <li key={item.id} className="card" data-status={item.status} aria-busy={busy}>
            <div className="card-head">
              <h3>{item.title}</h3>
              <StatusBadge status={item.status} />
            </div>
            <p className="card-body">{item.description}</p>
            {item.category || item.priority ? (
              <p className="chips">
                {item.category ? <span className="chip">{item.category}</span> : null}
                {item.priority ? (
                  <span className="chip" data-priority={item.priority}>
                    {item.priority} priority
                  </span>
                ) : null}
              </p>
            ) : null}
            <p className="meta">
              <span>{item.id}</span>
              {item.createdBy ? <span>by {item.createdBy}</span> : null}
              {created ? <span>{created}</span> : null}
            </p>
            {item.history && item.history.length > 0 ? <History entries={item.history} /> : null}
            {actions.length > 0 ? (
              <div className="actions" role="group" aria-label={`Actions for ${item.title}`}>
                {actions.map((action) => (
                  <button
                    key={action}
                    type="button"
                    className={`btn ${DANGEROUS.includes(action) ? "btn-outline" : "btn-primary"}`}
                    disabled={busy}
                    onClick={() => onAction(item, action)}
                  >
                    {ACTION_LABELS[action]}
                  </button>
                ))}
              </div>
            ) : (
              <p className="hint">No actions available.</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
