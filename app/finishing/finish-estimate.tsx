"use client";

import { useState } from "react";
import { deliveryMinimumRub, deliveryOrigin, deliveryRateRubPerKm } from "../site-settings";
import { rectangularArea } from "../../lib/finishing-area";

const rubles = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", maximumFractionDigits: 2 });
const decimal = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
const fields = [
  ["area", "Площадь покрытия, м²", "0.01", ""],
  ["wood", "Материал, ₽/м² (по каталогу)", "0.01", ""],
  ["finish", "Отделка, ₽/м² (ориентир)", "0.01", "650"],
  ["oil", "Расход покрытия, л/м² (ориентир)", "0.01", "0.10"],
  ["km", "Километраж по дороге, в одну сторону", "0.1", ""],
] as const;

export default function FinishEstimate() {
  const [values, setValues] = useState<Record<string, string>>({});
  const [length, setLength] = useState("");
  const [width, setWidth] = useState("");
  const rectangle = rectangularArea(length, width);
  const value = (key: string, initial = "") => {
    const raw = values[key] ?? initial;
    const number = Number(raw);
    return raw !== "" && Number.isFinite(number) && number >= 0 ? number : null;
  };
  const area = value("area");
  const wood = value("wood");
  const finish = value("finish", "650");
  const oil = value("oil", "0.10");
  const km = value("km");
  const painted = wood !== null && finish !== null ? wood + finish : null;
  const goods = area && painted !== null ? area * painted : null;
  const delivery = km !== null ? Math.max(deliveryMinimumRub, Math.round(km * deliveryRateRubPerKm)) : null;
  const total = goods !== null && delivery !== null ? goods + delivery : null;
  return (
    <section className="finish-process page-shell section-space" aria-labelledby="estimate-heading" id="estimate">
      <div className="section-heading"><div><p className="eyebrow">Материал · покрытие · доставка</p><h2 id="estimate-heading">Смета до объекта</h2></div>
      <p className="section-intro">Возьмите цену за м² из каталога, а километраж — из маршрута от рынка на 41-м км МКАД.</p></div>
      <details style={{ marginBottom: "1rem" }}>
        <summary>Рассчитать площадь по длине и ширине</summary>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "end", gap: "1rem", marginTop: ".75rem" }}>
          <label style={{ display: "grid", gap: ".4rem" }}>Длина, м<input inputMode="decimal" value={length} onChange={event => setLength(event.target.value)} /></label>
          <label style={{ display: "grid", gap: ".4rem" }}>Ширина, м<input inputMode="decimal" value={width} onChange={event => setWidth(event.target.value)} /></label>
          <button type="button" className="button button-dark" disabled={rectangle === null} onClick={() => {
            if (rectangle !== null) setValues(current => ({ ...current, area: String(rectangle) }));
          }}>Подставить площадь</button>
          <span role="status">{rectangle === null ? "Укажите две положительные величины" : decimal.format(rectangle) + " м²"}</span>
        </div>
      </details>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,230px),1fr))",gap:"1rem"}}>
        {fields.map(([key,label,step,initial]) => <label key={key} style={{display:"grid",gap:".4rem"}}>{label}<input type="number" min="0" step={step} inputMode="decimal" value={values[key] ?? initial} onChange={(event) => setValues({...values,[key]:event.target.value})} /></label>)}
      </div>
      <div className="finish-callout" aria-live="polite">
        <p>Материал с покрытием: <strong>{painted === null ? "укажите цену материала" : rubles.format(painted) + " / м²"}</strong><br />
        На указанную площадь: <strong>{goods === null ? "укажите площадь и цену" : rubles.format(goods)}</strong><br />
        Расход покрытия: <strong>{area && oil !== null ? decimal.format(area * oil) + " л" : "укажите площадь"}</strong><br />
        Доставка: <strong>{delivery === null ? "укажите километраж" : rubles.format(delivery)}</strong><br />
        Итого с доставкой: <strong>{total === null ? "—" : rubles.format(total)}</strong></p>
        <a className="text-link text-link-dark" href={"https://yandex.ru/maps/?rtt=auto&rtext=" + encodeURIComponent(deliveryOrigin + "~")} target="_blank" rel="noopener noreferrer">Открыть маршрут</a>
      </div>
      <p>650 ₽/м² — пример для предварительной сметы, не расценка «Лиственницы». 0,10 л/м² — ориентир для двух слоёв масла-лазури Gnature 425 по данным производителя. Расход зависит от древесины и способа нанесения; его можно поменять. Доставка: {deliveryRateRubPerKm} ₽/км, минимум {decimal.format(deliveryMinimumRub)} ₽. Точную смету и срок готовности подтверждает менеджер после выбора профиля, покрытия и партии.</p>
    </section>
  );
}
