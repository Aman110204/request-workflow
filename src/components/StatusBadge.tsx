import type { Status } from "@/lib/client/types";

export default function StatusBadge({ status }: { status: Status }) {
  return (
    <span className="badge" data-status={status}>
      {status}
    </span>
  );
}
