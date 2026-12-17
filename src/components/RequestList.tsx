import { ACTION_LABELS, availableActions } from "@/lib/client/actions";
import { ACTIONS, type Action, type Actor, type RequestItem } from "@/lib/client/types";
import StatusBadge from "./StatusBadge";

interface Props {
  items: RequestItem[];
  actor: Actor;
  showAllActions: boolean;
  pendingId: string | null;
  onAction: (item: RequestItem, action: Action) => void;
}

function formatDate(value: string | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString();
}

const DANGEROUS: readonly Action[] = ["reject", "cancel"];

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
            <p className="meta">
              <span>{item.id}</span>
              {item.createdBy ? <span>by {item.createdBy}</span> : null}
              {created ? <span>{created}</span> : null}
            </p>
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
