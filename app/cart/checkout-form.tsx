"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AddressDelivery, rubles, type DeliveryChoice } from "./address-delivery";
import { clearPending, readPending, recoverIntake, savePending, sendIntake, type PendingIntake } from "../../lib/site-intake-recovery";

type Line = { sku:string; quantity:string; unit:string; requested_options?:Record<string,string> };
type Phase = "loading" | "idle" | "reenter" | "unavailable" | "conflict" | "expired";
const MAX_AGE = 24 * 60 * 60 * 1000;

export default function CheckoutForm({version,deliveryEnabled,lines,goodsTotal,onPlaced,onBusy,onPendingChange}:
  {version:string;deliveryEnabled:boolean;lines:Line[]|null;goodsTotal:number|null;onPlaced:(receipt:string)=>void;
    onBusy:(busy:boolean)=>void;onPendingChange:(pending:boolean)=>void}) {
  const [mode,setMode]=useState("pickup");
  const [delivery,setDelivery]=useState<DeliveryChoice|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [phase,setPhase]=useState<Phase>("loading");
  const pending=useRef<PendingIntake|null>(null);
  const callbacks=useRef({onPlaced,onBusy,onPendingChange});
  callbacks.current={onPlaced,onBusy,onPendingChange};

  async function check(record:PendingIntake) {
    const result=await recoverIntake(record.key);
    if(result.kind==="received") {
      clearPending(window.sessionStorage); pending.current=null;
      callbacks.current.onPendingChange(false); callbacks.current.onPlaced(result.receipt);
    } else if(result.kind==="not_found") {
      setPhase(Date.now()-record.createdAt < MAX_AGE ? "reenter" : "expired");
    } else setPhase("unavailable");
    return result.kind;
  }
  useEffect(()=>{
    let record:PendingIntake|null=null;
    try { record=readPending(window.sessionStorage); } catch {}
    if(!record) {setPhase("idle");return;}
    pending.current=record; callbacks.current.onPendingChange(true);
    setBusy(true);callbacks.current.onBusy(true);
    void check(record).finally(()=>{setBusy(false);callbacks.current.onBusy(false);});
  // Restore only the key; personal data is never persisted.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  async function retryLookup() {
    if(!pending.current || busy) return;
    setBusy(true);onBusy(true);setError("");
    try { await check(pending.current); } finally {setBusy(false);onBusy(false);}
  }
  function startNew() {
    if(!window.confirm("Предыдущая заявка могла быть принята. Проверьте её у менеджера. Начать отдельную заявку и рискнуть дублированием?")) return;
    clearPending(window.sessionStorage);pending.current=null;onPendingChange(false);setPhase("idle");setError("");
  }
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(busy||!lines||!["idle","reenter"].includes(phase)) return;
    if(mode==="delivery"&&!delivery) {setError("Подтвердите адрес или выберите расчёт менеджером.");return;}
    const form=new FormData(event.currentTarget);
    const choice = mode==="pickup" ? {fulfillment:"pickup"}
      : delivery?.fulfillment==="delivery" ? {fulfillment:"delivery",quote:delivery.quote} : delivery;
    const payload=JSON.stringify({...choice,name:form.get("name"),phone:form.get("phone"),comment:form.get("comment"),
      consentAccepted:form.has("consent"),consentVersion:version,website:form.get("website"),lines});
    setBusy(true);onBusy(true);setError("");
    try {
      let record=pending.current;
      const retry=Boolean(record);
      if(record) {
        if(Date.now()-record.createdAt>=MAX_AGE) {setPhase("expired");return;}
      } else {
        record={key:crypto.randomUUID(),createdAt:Date.now()};
        if(!savePending(window.sessionStorage,record)) {setError("Не удалось безопасно сохранить ключ повтора в этой вкладке.");return;}
        pending.current=record;onPendingChange(true);
      }
      const result=await sendIntake(record.key,payload,retry);
      if(result.kind==="received") {
        clearPending(window.sessionStorage);pending.current=null;onPendingChange(false);onPlaced(result.receipt);return;
      }
      if(result.kind==="conflict") {setPhase("conflict");setError("Ключ уже связан с другой версией заявки. Проверьте статус перед новым обращением.");}
      else {setPhase("unavailable");setError("Отправка не подтверждена. Сначала проверьте статус заявки.");}
    } catch {
      setPhase("unavailable");setError("Ответ не получен. Заявка могла быть принята. Проверьте статус перед повтором.");
    } finally {setBusy(false);onBusy(false);}
  }
  return <form className="request-form site-checkout-form" onSubmit={submit}>
    <h2>Заявка на заказ</h2>
    {phase==="reenter" && <p role="status">По ключу заявка пока не найдена. Введите контакты заново и повторите отправку с тем же ключом.</p>}
    {["unavailable","conflict","expired"].includes(phase) && <div role="alert">
      <p>{phase==="expired" ? "Срок безопасного повтора истёк." : "Статус предыдущей заявки требует проверки."} Она могла быть принята.</p>
      <button type="button" disabled={busy} onClick={()=>void retryLookup()}>Проверить статус</button>{" "}
      <button type="button" disabled={busy} onClick={startNew}>Начать отдельную заявку</button>
    </div>}
    <fieldset disabled={busy || !["idle","reenter"].includes(phase)}>
      <legend>Получение</legend>
      <label className="consent"><input type="radio" name="fulfillment" checked={mode==="pickup"} onChange={()=>setMode("pickup")}/><span>Самовывоз · рынок 41-й км МКАД</span></label>
      <label className="consent"><input type="radio" name="fulfillment" checked={mode==="delivery"} onChange={()=>{setMode("delivery");setDelivery(null);}}/><span>Доставка на объект</span></label>
      {mode==="delivery" && <AddressDelivery ready={deliveryEnabled} warehouse onChoice={setDelivery} disabled={busy}/>}
      {mode==="delivery" && delivery?.fulfillment==="delivery" && <p role="status">Адрес доставки подтверждён.</p>}
      <div className="form-row">
        <label>Имя<input name="name" autoComplete="name" required maxLength={120}/></label>
        <label>Телефон<input name="phone" type="tel" autoComplete="tel" required minLength={10} maxLength={24} placeholder="+7 (___) ___-__-__"/></label>
      </div>
      <label>Комментарий к заявке<textarea name="comment" rows={2} maxLength={600}/></label>
      <label hidden>Сайт<input name="website" tabIndex={-1} autoComplete="off"/></label>
      <label className="consent"><input type="checkbox" name="consent" required/><span>Согласен на обработку персональных данных для оформления заявки.</span></label>
      <p className="consent-links"><Link href="/consent">Согласие</Link> · <Link href="/privacy">Политика обработки данных</Link></p>
      {mode==="delivery" && delivery?.fulfillment==="delivery" && <p>Доставка: {rubles(delivery.rubles)}</p>}
      {goodsTotal!==null && (mode==="pickup" || delivery?.fulfillment==="delivery") &&
        <p><strong>Предварительно всего: {rubles(goodsTotal + (mode==="delivery" && delivery?.fulfillment==="delivery" ? delivery.rubles : 0))}</strong></p>}
      <p>Менеджер подтвердит наличие, сумму и отгрузку. Товар пока не резервируется. Онлайн-оплата недоступна.</p>
      {error && <p role="alert">{error}</p>}
      <button className="button button-dark" type="submit" disabled={!lines||busy||!["idle","reenter"].includes(phase)}>{busy?"Проверяем…":"Передать заявку менеджеру"}</button>
    </fieldset>
  </form>;
}
