import type { ConflictBadgeItem } from "../../types";

export function ConflictBadge({ items }: { items: ConflictBadgeItem[] }) {
  if (items.length === 0) {
    return null;
  }

  return (
    <div className="conflictBadge" role="status" aria-live="polite">
      {items.map((item) => (
        <span
          className={item.tone === "warning" ? "conflictBadgeItem warning" : "conflictBadgeItem"}
          key={item.id}
        >
          <span>{item.message}</span>
          {item.onAction && item.actionLabel ? (
            <button type="button" onClick={() => item.onAction?.()}>
              {item.actionLabel}
            </button>
          ) : null}
        </span>
      ))}
    </div>
  );
}
