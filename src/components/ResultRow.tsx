import { useState, useEffect, useMemo, useRef, ReactNode } from "react";
import type { MouseEvent as ReactMouseEvent, DragEvent as ReactDragEvent, KeyboardEvent as ReactKeyboardEvent } from "react";
import { fileSrcForIconPath, appendIconRetryParam } from "../utils/iconUtils";

type ResultRowProps = {
  actions: ReactNode;
  children: ReactNode;
  className?: string;
  icon: string;
  iconPath?: string | null;
  iconRetryKey: number;
  onClick: () => void | Promise<void>;
  onContextMenu?: (event: ReactMouseEvent<HTMLDivElement>) => void;
  onDragStart?: (event: ReactDragEvent<HTMLDivElement>) => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => void;
  ref?: (element: HTMLDivElement | null) => void;
  role?: string;
  selected: boolean;
};

export function ResultRow({
  actions,
  children,
  className = "",
  icon,
  iconPath,
  iconRetryKey,
  onClick,
  onContextMenu,
  onDragStart,
  onKeyDown,
  ref,
  role = "button",
  selected,
}: ResultRowProps) {
  const iconSrc = useMemo(() => fileSrcForIconPath(iconPath), [iconPath]);
  const [imageRetry, setImageRetry] = useState(0);
  const [loadedIconSrc, setLoadedIconSrc] = useState<string | null>(null);
  const [failedIconSrc, setFailedIconSrc] = useState<string | null>(null);
  const imageFailedRef = useRef(false);
  const attemptedIconSrc = useMemo(
    () => appendIconRetryParam(iconSrc, imageRetry),
    [iconSrc, imageRetry],
  );
  const imageFailed = Boolean(attemptedIconSrc && failedIconSrc === attemptedIconSrc);
  const imageLoaded = Boolean(attemptedIconSrc && loadedIconSrc === attemptedIconSrc);

  useEffect(() => {
    imageFailedRef.current = false;
    setImageRetry(0);
  }, [iconSrc]);

  useEffect(() => {
    if (!imageFailedRef.current) {
      return;
    }

    imageFailedRef.current = false;
    setImageRetry(0);
    setFailedIconSrc(null);
  }, [iconRetryKey]);

  useEffect(() => {
    if (!iconSrc || !imageFailed || imageRetry >= 2) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setImageRetry((current) => current + 1);
    }, 250 * (imageRetry + 1));

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [iconSrc, imageFailed, imageRetry]);

  const showImageIcon = Boolean(attemptedIconSrc && imageLoaded && !imageFailed);

  return (
    <div
      aria-selected={selected}
      className={["resultItem", selected ? "selected" : "", className].filter(Boolean).join(" ")}
      draggable={Boolean(onDragStart)}
      onClick={onClick}
      onContextMenu={onContextMenu}
      onDragStart={onDragStart}
      onKeyDown={onKeyDown}
      ref={ref}
      role={role}
      tabIndex={0}
    >
      <span className={showImageIcon ? "resultIcon imageResultIcon" : "resultIcon"}>
        {attemptedIconSrc && !imageFailed ? (
          <img
            alt=""
            aria-hidden="true"
            className={showImageIcon ? "resultIconImage visible" : "resultIconImage"}
            draggable={false}
            onLoad={() => {
              imageFailedRef.current = false;
              setLoadedIconSrc(attemptedIconSrc);
              setFailedIconSrc(null);
            }}
            onError={() => {
              if ((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV) {
                console.debug("[icons] failed to load result icon", {
                  iconPath,
                  iconSrc: attemptedIconSrc,
                  retry: imageRetry,
                });
              }
              imageFailedRef.current = true;
              setLoadedIconSrc(null);
              setFailedIconSrc(attemptedIconSrc);
            }}
            src={attemptedIconSrc}
          />
        ) : null}
        <span className={showImageIcon ? "resultIconBadge hidden" : "resultIconBadge"}>{icon}</span>
      </span>
      <span className="resultText">{children}</span>
      <span className="resultActions">{actions}</span>
    </div>
  );
}
