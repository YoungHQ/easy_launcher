import type { MouseEvent as ReactMouseEvent } from "react";
import type {
  AiProvider,
  AiProviderModel,
  AiSelectionAction,
  SelectionActionSession,
} from "../../types";

type SelectionResultViewProps = {
  currentAction: AiSelectionAction | null;
  status: string;
  actions: AiSelectionAction[];
  overflowActions: AiSelectionAction[];
  selectedActionId: string | null;
  enabledModelCount: number;
  providerOptions: AiProvider[];
  selectedProviderId: string;
  selectedModelName: string;
  selectedProviderModels: AiProviderModel[];
  currentSession: SelectionActionSession | null | undefined;
  activeRequest: { requestId: string; assistantId: string } | null;
  onShellMouseDown: (event: ReactMouseEvent<HTMLElement>) => void;
  onSelectAction: (action: AiSelectionAction) => void | Promise<void>;
  onProviderChange: (providerId: string) => void | Promise<void>;
  onModelChange: (modelName: string) => void | Promise<void>;
  onInputChange: (value: string) => void;
  onSendFollowup: () => void | Promise<void>;
  onCancelRequest: () => void | Promise<void>;
  onCopyReply: (content: string) => void | Promise<void>;
  onSaveReplyAsPhrase: (content: string) => void | Promise<void>;
  onOpenAiSettings: () => void | Promise<void>;
  onClose: () => void;
  onResizeMouseDown: (event: ReactMouseEvent<HTMLButtonElement>) => void;
};

export function SelectionResultView({
  currentAction,
  status,
  actions,
  overflowActions,
  selectedActionId,
  enabledModelCount,
  providerOptions,
  selectedProviderId,
  selectedModelName,
  selectedProviderModels,
  currentSession,
  activeRequest,
  onShellMouseDown,
  onSelectAction,
  onProviderChange,
  onModelChange,
  onInputChange,
  onSendFollowup,
  onCancelRequest,
  onCopyReply,
  onSaveReplyAsPhrase,
  onOpenAiSettings,
  onClose,
  onResizeMouseDown,
}: SelectionResultViewProps) {
  return (
    <main className="selectionAssistantShell result" onMouseDown={onShellMouseDown}>
      <section className="selectionAssistantPanel" aria-label="划词 AI 小对话框">
        <header className="selectionAssistantHeader">
          <span>
            <strong>{currentAction?.selectionLabel ?? "划词 AI"}</strong>
            <small>{status}</small>
          </span>
          <button type="button" onClick={onClose} aria-label="关闭">
            关闭
          </button>
        </header>

        <div className="selectionActionTabs" role="group" aria-label="划词动作">
          {actions.map((action) => (
            <button
              className={action.assistantId === selectedActionId ? "active" : ""}
              type="button"
              key={action.assistantId}
              onClick={() => onSelectAction(action)}
            >
              {action.selectionLabel}
            </button>
          ))}
          {overflowActions.length > 0 ? (
            <select
              aria-label="更多划词动作"
              value={
                overflowActions.some((action) => action.assistantId === selectedActionId)
                  ? selectedActionId ?? ""
                  : ""
              }
              onChange={(event) => {
                const action = overflowActions.find(
                  (item) => item.assistantId === event.currentTarget.value,
                );
                if (action) {
                  onSelectAction(action);
                }
              }}
            >
              <option value="">更多</option>
              {overflowActions.map((action) => (
                <option key={action.assistantId} value={action.assistantId}>
                  {action.selectionLabel}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        {enabledModelCount === 0 ? (
          <div className="selectionModelMissing">
            <strong>请先在 AI / 供应商模型 中启用至少一个模型</strong>
            <button type="button" onClick={onOpenAiSettings}>
              打开设置
            </button>
          </div>
        ) : (
          <div className="selectionModelBar">
            <select
              aria-label="供应商"
              value={selectedProviderId}
              onChange={(event) => onProviderChange(event.target.value)}
            >
              {providerOptions.map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.name}
                </option>
              ))}
            </select>
            <select
              aria-label="模型"
              value={selectedModelName}
              onChange={(event) => onModelChange(event.target.value)}
            >
              {selectedProviderModels.map((model) => (
                <option key={model.id} value={model.modelName}>
                  {model.modelName}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="selectionChatList">
          {currentSession?.messages.map((message) => (
            <article className={`selectionChatMessage ${message.role}`} key={message.id}>
              <div>
                <strong>{message.role === "user" ? "你" : "AI"}</strong>
                {message.role === "assistant" && message.content ? (
                  <span className="selectionChatActions">
                    <button type="button" onClick={() => onCopyReply(message.content)}>
                      复制
                    </button>
                    <button type="button" onClick={() => onSaveReplyAsPhrase(message.content)}>
                      保存为短语
                    </button>
                  </span>
                ) : null}
              </div>
              <p>{message.content || (message.status === "streaming" ? "正在生成" : "")}</p>
              {message.error ? <small>{message.error}</small> : null}
            </article>
          ))}
          {currentSession?.error ? (
            <div className="selectionInlineError">{currentSession.error}</div>
          ) : null}
          {currentAction && !currentSession && enabledModelCount > 0 ? (
            <div className="selectionEmptyState">
              <span>正在准备请求</span>
            </div>
          ) : null}
        </div>

        <footer className="selectionComposer">
          <textarea
            autoFocus
            value={currentSession?.input ?? ""}
            onChange={(event) => onInputChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                onSendFollowup();
              }
            }}
            placeholder="继续追问"
          />
          {activeRequest ? (
            <button type="button" onClick={onCancelRequest}>
              停止
            </button>
          ) : (
            <button type="button" onClick={onSendFollowup} disabled={!currentSession?.input.trim()}>
              发送
            </button>
          )}
        </footer>
        <button
          type="button"
          className="selectionResizeHandle"
          onMouseDown={onResizeMouseDown}
          aria-label="调整窗口大小"
          title="调整窗口大小"
        />
      </section>
    </main>
  );
}
