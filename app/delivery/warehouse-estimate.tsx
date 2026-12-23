"use client";
import { useRef, useState } from "react";
import { AddressPicker } from "./address-picker";

const fmt = new Intl.NumberFormat("ru-RU",{maximumFractionDigits:3});
type Estimate = {meters:number; rubles:number; rateRubPerKm:number; minimumRub:number};

export function WarehouseEstimate() {
  const [address,setAddress]=useState("");
  const [consent,setConsent]=useState(false);
  const [exactHouse,setExactHouse]=useState(false);
  const inFlight=useRef(false);
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState<Estimate|null>(null);
  const [error,setError]=useState("");
  async function calculate(nextAddress:string, agreed:boolean) {
    if (!agreed || nextAddress.trim().length<8 || inFlight.current) return;
    inFlight.current=true; setBusy(true); setResult(null); setError("");
    try {
      const response=await fetch("/api/site/delivery-estimate",{method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify({address:nextAddress,consent:agreed}),signal:AbortSignal.timeout(12000)});
      if (response.ok) setResult((await response.json()).quote);
      else setError(response.status===422?"Не нашли точный адрес или автомобильный маршрут. Проверьте город, улицу и дом."
        :response.status===429?"Слишком много запросов. Попробуйте позже.":"Расчёт сейчас недоступен. Уточните стоимость у менеджера.");
    } catch { setError("Расчёт сейчас недоступен. Уточните стоимость у менеджера."); } finally {inFlight.current=false;setBusy(false);}
  }
  return <form className="delivery-card" onSubmit={e=>{e.preventDefault();void calculate(address,consent);}}>
    <strong>Оценка доставки по адресу</strong>
    <AddressPicker disabled={busy} onChange={(next,exact)=>{
      setAddress(next);setExactHouse(exact);
      if (next!==address) {setResult(null);setError("");}
      if (exact && consent && (next!==address || !exactHouse)) void calculate(next,consent);
    }} />
    <label className="consent"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>{
      const agreed=e.target.checked;setConsent(agreed);setResult(null);setError("");
      if (agreed && exactHouse) void calculate(address,agreed);
    }} />
      <span>Разрешаю использовать адрес для расчёта стоимости доставки.</span></label>
    <button className="button button-dark" disabled={busy||!consent||address.trim().length<8}>{busy?"Считаем…":"Рассчитать доставку"}</button>
    <p role="status" aria-live="polite">{result ? <>Стоимость доставки: <strong>{fmt.format(result.rubles)} ₽</strong> · {fmt.format(result.meters/1000)} км</>
      : busy ? "Рассчитываем стоимость…" : error || (address && !consent ? "Разрешите расчёт, чтобы увидеть стоимость." : "Стоимость появится после расчёта адреса.")}</p>
    <p>Предварительная оценка по маршруту легкового автомобиля. Возможность подъезда грузовика и итоговую цену подтвердит менеджер.</p>
    <small>Карта дорог: <a href="https://www.openstreetmap.org/copyright" rel="noreferrer">© OpenStreetMap contributors</a>. <a href="/delivery-data/">Лицензия и данные расчёта</a>.</small>
  </form>;
}
