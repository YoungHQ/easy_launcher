export function isInteractiveDragTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    Boolean(
      target.closest(
        "button, input, textarea, select, label, nav, [role='button'], .aiSettingsItem, .resultItem",
      ),
    )
  );
}
