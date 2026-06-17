import { NumericStepper } from "./NumericStepper";

export function WeightInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <NumericStepper
      label={label}
      value={value}
      min={0}
      max={3}
      step={0.1}
      bigStep={0.5}
      presets={[
        { label: "低", value: 0.5 },
        { label: "默认", value: 1 },
        { label: "高", value: 1.5 },
        { label: "很高", value: 2 },
      ]}
      onChange={onChange}
    />
  );
}
