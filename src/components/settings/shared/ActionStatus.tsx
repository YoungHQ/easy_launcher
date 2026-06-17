import type { ActionNotice, ActionNoticeAction } from "../../../types/common";

type ActionStatusProps = {
  notice: ActionNotice;
  onAction: (action: ActionNoticeAction) => void | Promise<void>;
};

export function ActionStatus({ notice, onAction }: ActionStatusProps) {
  return (
    <div className="actionStatus" aria-live="polite">
      <span>{notice.message}</span>
      {notice.actions && notice.actions.length > 0 ? (
        <span className="actionStatusActions">
          {notice.actions.map((action) => (
            <button type="button" key={`${action.id}:${action.label}`} onClick={() => onAction(action)}>
              {action.label}
            </button>
          ))}
        </span>
      ) : null}
    </div>
  );
}
