import type { AppError } from "../../types";

export function ErrorNotice({ error, onDismiss }: { error: AppError; onDismiss: () => void }) {
  return (
    <div className="errorNotice" role="alert">
      <span className="errorScope">{error.scope}</span>
      <span className="errorText">
        <strong>{error.title}</strong>
        <small>{error.message}</small>
      </span>
      <button type="button" onClick={onDismiss} aria-label="关闭错误提示">
        关闭
      </button>
    </div>
  );
}
