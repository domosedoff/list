"use client";

import { useState } from "react";
import styles from "./finishing.module.css";

function positiveLength(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null;
  const number = Number(normalized);
  return Number.isFinite(number) && number > 0 ? number : null;
}

const areaFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });

export function AreaCalculator() {
  const [length, setLength] = useState("");
  const [width, setWidth] = useState("");
  const parsedLength = positiveLength(length);
  const parsedWidth = positiveLength(width);
  const area = parsedLength !== null && parsedWidth !== null ? parsedLength * parsedWidth : null;
  const result = area !== null && Number.isFinite(area) ? area : null;

  return (
    <aside className={styles.calculator} aria-labelledby="finishing-calculator-title">
      <p className="eyebrow">Калькулятор площади</p>
      <h3 id="finishing-calculator-title">Прямоугольная поверхность</h3>
      <p>Введите длину и ширину в метрах. Для нескольких участков сложите их площади.</p>
      <div className={styles.fields}>
        <label>Длина, м<input inputMode="decimal" type="text" value={length} onChange={(event) => setLength(event.target.value)} placeholder="Например, 4" /></label>
        <label>Ширина, м<input inputMode="decimal" type="text" value={width} onChange={(event) => setWidth(event.target.value)} placeholder="Например, 3" /></label>
      </div>
      <div className={styles.result} role="status" aria-live="polite">
        <span>Площадь</span>
        <strong>{result === null ? "—" : areaFormat.format(result) + " м²"}</strong>
      </div>
      <p className={styles.calculatorNote}>Расчёт показывает геометрическую площадь без запаса и стоимости обработки.</p>
    </aside>
  );
}

