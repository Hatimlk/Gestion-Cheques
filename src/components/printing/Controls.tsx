import { useState, type ReactNode } from "react";
export function Num({
  label,
  value,
  on,
  min = -1000,
  max = 1000,
  step = 0.1,
}: {
  label: string;
  value: number;
  on: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  const [draft, set] = useState<string | null>(null);
  return (
    <label>
      {label}
      <input
        type="number"
        step={step}
        min={min}
        max={max}
        value={draft ?? value}
        onBlur={() => set(null)}
        onChange={(e) => {
          const n = e.target.valueAsNumber;
          set(e.target.value);
          if (n >= min && n <= max && e.target.validity.valid) on(n);
        }}
      />
    </label>
  );
}
export function Choice({
  label,
  value,
  on,
  options,
}: {
  label: string;
  value: number;
  on: (v: number) => void;
  options: readonly string[];
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => on(+e.target.value)}>
        {options.map((o, i) => (
          <option key={o} value={i}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Toggle({
  children,
  value,
  on,
}: {
  children: ReactNode;
  value: boolean;
  on: (v: boolean) => void;
}) {
  return (
    <label className="tick">
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => on(e.target.checked)}
      />
      {children}
    </label>
  );
}
export const angles = ["0°", "90°", "180°", "270°"];
