import { useEffect, useRef, useState } from "react";

export function InlineRename({
  value,
  fallback,
  ariaLabel,
  onCommit,
}: {
  value: string;
  fallback: string;
  ariaLabel: string;
  onCommit: (value: string) => void | Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const restoreFocusAfterEditRef = useRef(false);
  const skipNextBlurCommitRef = useRef(false);

  useEffect(() => {
    if (!editing) {
      setDraft(value);
    }
  }, [editing, value]);

  useEffect(() => {
    if (!editing && restoreFocusAfterEditRef.current) {
      restoreFocusAfterEditRef.current = false;
      window.requestAnimationFrame(() => buttonRef.current?.focus());
    }
  }, [editing]);

  function startEditing() {
    skipNextBlurCommitRef.current = false;
    setDraft(value);
    setEditing(true);
  }

  function commitDraft(restoreFocus = false) {
    const nextValue = draft.trim() || fallback;
    restoreFocusAfterEditRef.current = restoreFocus;
    setEditing(false);
    setDraft(nextValue);
    if (nextValue !== value) {
      void onCommit(nextValue);
    }
  }

  function cancelDraft() {
    skipNextBlurCommitRef.current = true;
    restoreFocusAfterEditRef.current = true;
    setDraft(value);
    setEditing(false);
  }

  if (editing) {
    return (
      <input
        className="inlineRenameInput"
        aria-label={ariaLabel}
        autoFocus
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={(event) => event.currentTarget.select()}
        onBlur={() => {
          if (skipNextBlurCommitRef.current) {
            skipNextBlurCommitRef.current = false;
            return;
          }
          commitDraft();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commitDraft(true);
            return;
          }

          if (event.key === "Escape") {
            event.preventDefault();
            cancelDraft();
          }
        }}
      />
    );
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      className="inlineRenameButton"
      aria-label={`${ariaLabel}，按 Enter 编辑`}
      title="双击编辑显示名称"
      onDoubleClick={startEditing}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === "F2") {
          event.preventDefault();
          startEditing();
        }
      }}
    >
      <span>{value.trim() || fallback}</span>
    </button>
  );
}
