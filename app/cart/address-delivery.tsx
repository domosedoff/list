"use client";

import { useState } from "react";
import type { DeliveryQuote } from "../../lib/site-delivery";
import { deliveryOrigin } from "../site-settings";

export type DeliveryChoice = { fulfillment:"pickup" } | { fulfillment:"delivery"; quote:string; rubles:number } |
  { fulfillment:"manual_delivery"; address:string };

export const rubles = (value:number) => new Intl.NumberFormat("ru-RU",{style:"currency",currency:"RUB",maximumFractionDigits:2}).format(value);

export function AddressDelivery({ ready, onChoice, disabled = false }:
  { ready:boolean; onChoice?:(choice:DeliveryChoice|null)=>void; disabled?:boolean }) {
  const [address,setAddress]=useState("");
  const [quote,setQuote]=useState<DeliveryQuote|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [manual,setManual]=useState(false);
  const [consent,setConsent]=useState(false);
  async function calculate() {
    setBusy(true);setError("");setQuote(null);onChoice?.(null);
    try {
      const r=await fetch("/api/site/delivery",{method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify({address,addressShareAccepted:consent}),signal:AbortSignal.timeout(15000)});
      const data=await r.json();
      if(!r.ok||!data.quote) {
        setError(r.status===422?"Уточните населённый пункт, улицу и номер дома.":"Не удалось рассчитать маршрут. Попробуйте позже или уточните у менеджера.");
        return;
      }
      setQuote(data.quote);
    } catch {setError("Не удалось рассчитать маршрут. Попробуйте позже.");}
    finally {setBusy(false);}
  }
  return <div className="delivery-card">
    <strong>Доставка от рынка 41-й км МКАД</strong>
    {(ready || onChoice) && <label>Адрес доставки<input autoComplete="street-address" value={address} maxLength={240}
      placeholder="Город, улица, дом" disabled={busy||disabled} onChange={event=>{
        const next=event.target.value;setAddress(next);setQuote(null);setError("");
        onChoice?.(manual && next.trim().length>=8?{fulfillment:"manual_delivery",address:next}:null);
      }}/></label>}
    {ready && !manual && <>
      <label className="consent"><input type="checkbox" checked={consent} disabled={disabled || busy} onChange={e=>{
        setConsent(e.target.checked);if(!e.target.checked){setQuote(null);onChoice?.(null);}
      }}/><span>Передать адрес в Яндекс Карты для расчёта маршрута. Имя и телефон не нужны.</span></label>
      <button className="button button-dark" type="button" disabled={busy||disabled||!consent||address.trim().length<8}
        onClick={()=>void calculate()}>{busy?"Считаем…":"Рассчитать доставку"}</button>
    </>}
    {error && <p role="status">{error}</p>}
    {quote && <div aria-live="polite">
      <p>{quote.address}</p><p><strong>{rubles(quote.rubles)}</strong> · {new Intl.NumberFormat("ru-RU",{maximumFractionDigits:3}).format(quote.meters/1000)} км по дороге</p>
      <small>Предварительно. Маршрут рассчитан Яндекс Картами; менеджер подтвердит условия доставки.</small>
      <p><a href={"https://yandex.ru/maps/?rtt=auto&rtext=" + encodeURIComponent(deliveryOrigin + "~" + quote.address)} target="_blank" rel="noopener noreferrer">Открыть в Яндекс Картах</a></p>
      {onChoice && <div><button className="button button-dark" type="button" disabled={disabled} onClick={()=>{
        if(Date.now()>quote.expiresAt){setError("Срок расчёта истёк. Рассчитайте доставку ещё раз.");onChoice(null);return;}
        onChoice({fulfillment:"delivery",quote:quote.token,rubles:quote.rubles});
      }}>Подтвердить этот адрес</button></div>}
    </div>}
    {!ready && <p>Автоматический расчёт пока недоступен.</p>}
    {onChoice && (!quote||manual) && <label className="consent">
      <input type="checkbox" checked={manual} disabled={busy||disabled} onChange={event=>{
        const next=event.target.checked;setManual(next);
        onChoice(next&&address.trim().length>=8?{fulfillment:"manual_delivery",address}:null);
      }}/><span>Попросить менеджера рассчитать доставку</span>
    </label>}
  </div>;
}
