"use client";

import { useState } from "react";
import styles from "./terrace.module.css";

const shades = [
  { name: "Натуральный", note: "Светлый тон и хорошо заметные волокна.", position: "left center" },
  { name: "Тик", note: "Тёплый янтарно-коричневый тон.", position: "center" },
  { name: "Графит", note: "Тёмный тон, рисунок дерева остаётся заметным.", position: "right center" },
] as const;

export default function TerraceColors() {
  const [selected, setSelected] = useState(0);
  return <>
    <div className={styles.shades} role="group" aria-label="Три примера оттенков">
      {shades.map(({ name, position }, index) => <button key={name} type="button" className={styles.shade}
        aria-pressed={selected === index} onClick={() => setSelected(index)}>
        <span className={styles.shadePhoto} style={{ backgroundPosition: position }} aria-hidden="true" />
        <span className={styles.shadeName}>{name}</span>
      </button>)}
    </div>
    <p className={styles.shadeCaption} aria-live="polite">
      <strong>{shades[selected].name}.</strong> {shades[selected].note} Цвета на экране — визуализации, не выкрасы.
    </p>
  </>;
}
