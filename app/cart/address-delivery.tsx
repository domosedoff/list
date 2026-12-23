"use client";

import { useRef, useState } from "react";
import { AddressPicker } from "../delivery/address-picker";
import type { DeliveryQuote } from "../../lib/site-delivery";

export type DeliveryChoice = { fulfillment:"pickup" } | { fulfillment:"delivery"; quote:string; rubles:number } |
  { fulfillment:"manual_delivery"; address:string };

export const rubles = (value:number) => new Intl.NumberFormat("ru-RU",{style:"currency",currency:"RUB",maximumFractionDigits:2}).format(value);

export function AddressDelivery({ ready, warehouse = false, onChoice, onEstimate, disabled = false }:
  { ready:boolean; warehouse?:boolean; onChoice?:(choice:DeliveryChoice|null)=>void;
    onEstimate?:(choice:DeliveryChoice|null)=>void; disabled?:boolean }) {
  const [address,setAddress]=useState("");
  const [quote,setQuote]=useState<DeliveryQuote|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [manual,setManual]=useState(false);
  const [consent,setConsent]=useState(false);
  const [exactHouse,setExactHouse]=useState(false);
  const inFlight=useRef(false);
  function addressChanged(next:string,exact=false) {
    setAddress(next);setExactHouse(exact);
    if (next!==address) {
      setQuote(null);setError("");onEstimate?.(null);
      onChoice?.(manual && next.trim().length>=8?{fulfillment:"manual_delivery",address:next}:null);
    }
    if (warehouse && exact && consent && (next!==address || !exactHouse)) void calculate(next,consent);
  }
  async function calculate(nextAddress=address, agreed=consent) {
    if (!ready || manual || disabled || !agreed || nextAddress.trim().length<8 || inFlight.current) return;
    inFlight.current=true;
    setBusy(true);setError("");setQuote(null);onChoice?.(null);onEstimate?.(null);
    try {
      const r=await fetch(warehouse?"/api/site/delivery-estimate":"/api/site/delivery",{method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify(warehouse ? {address:nextAddress,consent:agreed,checkout:Boolean(onChoice)} : {address:nextAddress}),signal:AbortSignal.timeout(15000)});
      const data=await r.json();
      if(!r.ok||!data.quote) {
        setError(r.status===422?"Уточните населённый пункт, улицу и номер дома.":"Не удалось рассчитать маршрут. Попробуйте позже или уточните у менеджера.");
        return;
      }
      const calculated={...data.quote,address:data.quote.address ?? nextAddress.trim()};
      setQuote(calculated);
      if (warehouse && !onChoice) onEstimate?.({fulfillment:"delivery",quote:"",rubles:calculated.rubles});
    } catch {setError("Не удалось рассчитать маршрут. Попробуйте позже.");}
    finally {inFlight.current=false;setBusy(false);}
  }
  return <div className="delivery-card">
    <strong>Доставка от рынка 41-й км МКАД</strong>
    {(ready || onChoice) && (warehouse ? <AddressPicker disabled={busy||disabled} onChange={addressChanged} />
      : <label>Адрес доставки<input autoComplete="street-address" value={address} maxLength={240}
        placeholder="Город, улица, дом" disabled={busy||disabled} onChange={event=>addressChanged(event.target.value)} /></label>)}
    {ready && !manual && <>
      <label className="consent"><input type="checkbox" checked={consent} disabled={disabled || busy} onChange={e=>{
        const agreed=e.target.checked;setConsent(agreed);
        if(!agreed){setQuote(null);setError("");onChoice?.(null);onEstimate?.(null);}
        else if (warehouse && exactHouse) void calculate(address,agreed);
      }}/><span>{warehouse ? "Разрешаю использовать адрес для расчёта стоимости доставки." : "Передать адрес в Яндекс Карты для расчёта маршрута"}</span></label>
      <button className="button button-dark" type="button" disabled={busy||disabled||!consent||address.trim().length<8}
        onClick={()=>void calculate()}>{busy?"Считаем…":"Рассчитать доставку"}</button>
    </>}
    {busy && <p role="status">Рассчитываем стоимость…</p>}
    {error && <p role="status">{error}</p>}
    {warehouse && ready && !manual && address && !consent && <p>Разрешите расчёт, чтобы увидеть стоимость.</p>}
    {quote && <div aria-live="polite">
      <p>{quote.address}</p><p>Стоимость доставки: <strong>{rubles(quote.rubles)}</strong> · {new Intl.NumberFormat("ru-RU",{maximumFractionDigits:3}).format(quote.meters/1000)} км по дороге</p>
      <small>{warehouse ? <>Предварительный расчёт по автомобильным дорогам. Условия доставки подтвердит менеджер. Карта: <a href="https://www.openstreetmap.org/copyright" rel="noreferrer">© OpenStreetMap contributors</a>.</>
          : "Предварительно. Маршрут рассчитан Яндекс Картами; менеджер подтвердит условия доставки."}</small>
      {onChoice && <div><button className="button button-dark" type="button" disabled={disabled} onClick={()=>{
        if(!quote.token || !Number.isFinite(quote.expiresAt) || Date.now()>quote.expiresAt){setError("Срок расчёта истёк. Рассчитайте доставку ещё раз.");onChoice(null);return;}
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
