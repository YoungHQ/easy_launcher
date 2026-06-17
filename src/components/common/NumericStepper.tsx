import { useEffect, useState } from "react";
import type { NumericStepperPreset, SettingsFocusTarget } from "../../types";

function stepDecimalPlaces(step: number): number {
  const normalizedStep = String(step);
  const decimalPart = normalizedStep.split(".")[1];
  return decimalPart ? decimalPart.length : 0;
}

function normalizeStepperValue(value: number, min: number, max: number, step: number): number {
  const clampedValue = Math.min(max, Math.max(min, value));
  const decimalPlaces = stepDecimalPlaces(step);
  const steppedValue = Math.round(clampedValue / step) * step;
  return Number(Math.min(max, Math.max(min, steppedValue)).toFixed(decimalPlaces));
}

function formatStepperValue(value: number, step: number): string {
  if (!Number.isFinite(value)) {
    return "";
  }

  const decimalPlaces = stepDecimalPlaces(step);
  return decimalPlaces === 0 ? String(Math.round(value)) : value.toFixed(decimalPlaces);
}

export function NumericStepper({
  label,
  value,
  min,
  max,
  step,
  bigStep = step * 10,
  presets = [],
  focusId,
  onChange,
  onCancel,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  bigStep?: number;
  presets?: NumericStepperPreset[];
  focusId?: SettingsFocusTarget;
  onChange: (value: number) => void | Promise<void>;
  onCancel?: () => void;
}) {
  const [inputValue, setInputValue] = useState(formatStepperValue(value, step));
  const [error, setError] = useState<string | null>(null);
  const rangeLabel = `${formatStepperValue(min, step)}-${formatStepperValue(max, step)}`;

  useEffect(() => {
    setInputValue(formatStepperValue(value, step));
    setError(null);
  }, [step, value]);

  function commitValue(nextValue: number) {
    const normalizedValue = normalizeStepperValue(nextValue, min, max, step);
    setInputValue(formatStepperValue(normalizedValue, step));
    setError(null);
    void onChange(normalizedValue);
  }

  function validationMessageForInput(nextInputValue: string): string | null {
    const trimmed = nextInputValue.trim();
    if (!trimmed) {
      return "请输入数字";
    }

    const parsedValue = Number(trimmed);
    if (!Number.isFinite(parsedValue)) {
      return "请输入数字";
    }

    if (parsedValue < min || parsedValue > max) {
      return `范围：${rangeLabel}`;
    }

    return null;
  }

  function commitInput() {
    const trimmed = inputValue.trim();
    const parsedValue = Number(trimmed);
    if (!trimmed || !Number.isFinite(parsedValue)) {
      setInputValue(formatStepperValue(value, step));
      setError(null);
      return;
    }

    commitValue(parsedValue);
  }

  function stepBy(delta: number) {
    const parsedValue = Number(inputValue.trim());
    const baseValue =
      Number.isFinite(parsedValue) && parsedValue >= min && parsedValue <= max
        ? parsedValue
        : value;
    commitValue(baseValue + delta);
  }

  return (
    <div
      className={error ? "numericStepper invalid" : "numericStepper"}
      data-settings-focus={focusId}
      tabIndex={focusId ? -1 : undefined}
    >
      <span className="numericStepperLabel">{label}</span>
      <button
        type="button"
        className="numericStepButton"
        aria-label={`${label} 减少`}
        onClick={() => stepBy(-step)}
      >
        -
      </button>
      <input
        className="numericStepperRange"
        aria-label={`${label}滑杆`}
        type="range"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? normalizeStepperValue(value, min, max, step) : min}
        onChange={(event) => commitValue(Number(event.target.value))}
      />
      <button
        type="button"
        className="numericStepButton"
        aria-label={`${label} 增加`}
        onClick={() => stepBy(step)}
      >
        +
      </button>
      <input
        className="numericStepperInput"
        aria-label={label}
        inputMode="decimal"
        value={inputValue}
        onChange={(event) => {
          const nextInputValue = event.target.value;
          setInputValue(nextInputValue);
          setError(validationMessageForInput(nextInputValue));
        }}
        onBlur={commitInput}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commitInput();
            event.currentTarget.blur();
            return;
          }

          if (event.key === "Escape" && onCancel) {
            event.preventDefault();
            setInputValue(formatStepperValue(value, step));
            setError(null);
            onCancel();
            return;
          }

          if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
            event.preventDefault();
            stepBy(event.shiftKey ? -bigStep : -step);
            return;
          }

          if (event.key === "ArrowRight" || event.key === "ArrowUp") {
            event.preventDefault();
            stepBy(event.shiftKey ? bigStep : step);
            return;
          }

          if (event.key === "Home") {
            event.preventDefault();
            commitValue(min);
            return;
          }

          if (event.key === "End") {
            event.preventDefault();
            commitValue(max);
          }
        }}
      />
      {presets.length > 0 ? (
        <span className="numericStepperPresets" aria-label={`${label}常用档位`}>
          {presets.map((preset) => (
            <button type="button" key={`${label}:${preset.label}`} onClick={() => commitValue(preset.value)}>
              {preset.label}
            </button>
          ))}
        </span>
      ) : null}
      {error ? <small className="numericStepperError">{error}</small> : null}
    </div>
  );
}
