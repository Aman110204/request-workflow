import { SEED_USERS } from "@/lib/client/users";
import type { Actor } from "@/lib/client/types";

interface Props {
  actor: Actor;
  onChange: (user: Actor) => void;
}

export default function UserSwitcher({ actor, onChange }: Props) {
  return (
    <div className="field">
      <label htmlFor="user-switcher">Acting as</label>
      <select
        id="user-switcher"
        value={actor.id}
        onChange={(event) => {
          const next = SEED_USERS.find((u) => u.id === event.target.value);
          if (next) onChange(next);
        }}
      >
        {SEED_USERS.map((user) => (
          <option key={user.id} value={user.id}>
            {user.id} ({user.role})
          </option>
        ))}
      </select>
    </div>
  );
}
