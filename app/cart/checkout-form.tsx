"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { AddressDelivery, rubles, type DeliveryChoice } from "./address-delivery";

type Line = {sku:string;quantity:string;unit:string;requested_options?:Record<string,string>};

export default function CheckoutForm({version,deliveryEnabled,pickupPilot=false,lines,goodsTotal,onPlaced,onBusy}:
  {version:string;deliveryEnabled:boolean;pickupPilot?:boolean;lines:Line[]|null;goodsTotal:number|null;onPlaced:(receipt:string)=>void;onBusy:(busy:boolean)=>void}) {
  const [mode,setMode]=useState("pickup");
  const [delivery,setDelivery]=useState<DeliveryChoice|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const attempt=useRef<{payload:string;key:string}|null>(null);
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(busy||!lines) return;
    if(mode==="delivery"&&!delivery) {setError("Подтвердите адрес или выберите расчёт менеджером.");return;}
    const form=new FormData(event.currentTarget);
    const choice = mode==="pickup" ? { fulfillment:"pickup" }
      : delivery?.fulfillment==="delivery" ? { fulfillment:"delivery",quote:delivery.quote } : delivery;
    const payload=JSON.stringify({...choice,
      name:form.get("name"),phone:form.get("phone"),comment:form.get("comment"),
      consentAccepted:form.has("consent"),consentVersion:version,website:form.get("website"),lines});
    if(attempt.current?.payload!==payload) attempt.current={payload,key:crypto.randomUUID()};
    setBusy(true);onBusy(true);setError("");
    try {
      const r=await fetch("/api/site/intake",{method:"POST",body:payload,
        headers:{"content-type":"application/json","idempotency-key":attempt.current.key},signal:AbortSignal.timeout(12000)});
      const data=await r.json();
      if(r.ok&&typeof data.receipt==="string") onPlaced(data.receipt);
      else if(data.error==="pickup_pilot_only") setError("Доступен только самовывоз: по одной упаковке кляймеров 50 и 150 шт.");
      else if(data.error==="quote_expired") setError("Срок расчёта истёк. Пересчитайте доставку перед отправкой.");
      else if(data.error==="cart_changed") setError("Не удалось подтвердить позиции. Проверьте варианты и количество в корзине.");
      else setError("Не удалось подтвердить отправку. Корзина сохранена. Повторите с теми же данными, чтобы не создать дубль.");
    } catch {setError("Не получили подтверждение от CRM. Повторите с теми же данными, чтобы не создать дубль.");}
    finally {setBusy(false);onBusy(false);}
  }
  return <form className="request-form site-checkout-form" onSubmit={submit}>
    <h2>Заявка на заказ</h2>
    <fieldset disabled={busy}>
      <legend>Получение</legend>
      <label className="consent"><input type="radio" name="fulfillment" checked={mode==="pickup"} onChange={()=>setMode("pickup")}/><span>Самовывоз · рынок 41-й км МКАД</span></label>
      {!pickupPilot && <label className="consent"><input type="radio" name="fulfillment" checked={mode==="delivery"} onChange={()=>{setMode("delivery");setDelivery(null);}}/><span>Доставка на объект</span></label>}
      {mode==="delivery" && <AddressDelivery ready={deliveryEnabled} warehouse onChoice={setDelivery} disabled={busy}/>}
      {mode==="delivery" && delivery?.fulfillment==="delivery" && <p role="status">Адрес доставки подтверждён.</p>}
      <div className="form-row">
        <label>Имя<input name="name" autoComplete="name" required maxLength={120}/></label>
        <label>Телефон<input name="phone" type="tel" autoComplete="tel" required minLength={10} maxLength={24} placeholder="+7 (___) ___-__-__"/></label>
      </div>
      <label>Комментарий к заказу<textarea name="comment" rows={2} maxLength={600}/></label>
      <label hidden>Сайт<input name="website" tabIndex={-1} autoComplete="off"/></label>
      <label className="consent"><input type="checkbox" name="consent" required/><span>Согласен на обработку персональных данных для оформления заявки.</span></label>
      <p className="consent-links"><Link href="/consent">Согласие</Link> · <Link href="/privacy">Политика обработки данных</Link></p>
      {mode==="delivery" && delivery?.fulfillment==="delivery" && <p>Доставка: {rubles(delivery.rubles)}</p>}
      {goodsTotal !== null && (mode==="pickup" || delivery?.fulfillment==="delivery") &&
        <p><strong>Предварительно всего: {rubles(goodsTotal + (mode==="delivery" && delivery?.fulfillment==="delivery" ? delivery.rubles : 0))}</strong></p>}
      {pickupPilot
        ? <p>Продавец: ООО «Лиственница». Оплата при самовывозе, без предоплаты на сайте. Дождитесь подтверждения менеджера; заявка сама по себе не резервирует товар.</p>
        : <p>Без онлайн-оплаты. Менеджер подтвердит наличие, сумму и условия отгрузки. Товар пока не резервируется.</p>}
      {error && <p role="alert">{error}</p>}
      <button className="button button-dark" type="submit" disabled={!lines||busy}>{busy?"Отправляем…":"Передать заявку менеджеру"}</button>
    </fieldset>
  </form>;
}
