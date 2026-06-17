import type { ReactNode } from "react";
import type { SettingsEmptyAction } from "../../../types/common";

export function SettingsEmpty({
  title,
  detail,
  actions = [],
}: {
  title: string;
  detail?: ReactNode;
  actions?: SettingsEmptyAction[];
}) {
  return (
    <div className="settingsEmpty">
      <span className="settingsEmptyText">
        <strong>{title}</strong>
        {detail ? <small>{detail}</small> : null}
      </span>
      {actions.length > 0 ? (
        <span className="settingsEmptyActions">
          {actions.map((action) => (
            <button
              type="button"
              key={action.id}
              title={action.title}
              disabled={action.disabled}
              onClick={() => {
                void action.onClick();
              }}
            >
              {action.label}
            </button>
          ))}
        </span>
      ) : null}
    </div>
  );
}
