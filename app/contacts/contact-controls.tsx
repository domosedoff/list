"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export function PickupMap({ src }: { src: string }) {
  const [open, setOpen] = useState(false);
  return open
    ? <iframe className="contacts-map" src={src} title="Склад Лиственницы на 41-м км МКАД, Яндекс Карты"
        referrerPolicy="no-referrer" loading="lazy" />
    : <button type="button" className="button button-outline" onClick={() => setOpen(true)}>Показать карту</button>;
}

export function ContactFeedback({ version, phone }: { version: string | null; phone: { href: string; label: string } }) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [key, setKey] = useState("");
  if (!version) return <p>Пока онлайн-форма не принимает сообщения. Позвоните: <a href={phone.href}>{phone.label}</a>.</p>;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || sent) return;
    const values = new FormData(event.currentTarget);
    const id = key || crypto.randomUUID();
    setKey(id);
    setBusy(true);
    setStatus("");
    try {
      const response = await fetch("/api/site/contact", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": id },
        body: JSON.stringify({ name: values.get("name"), phone: values.get("phone"), message: values.get("message"),
          website: values.get("website"), consentAccepted: values.get("consent") === "yes", consentVersion: version }),
      });
      if (!response.ok) {
        if (response.status === 400 || response.status === 409) setKey("");
        setStatus("Не удалось отправить. Проверьте поля и попробуйте ещё раз.");
        return;
      }
      const result = await response.json();
      if (typeof result.receipt !== "string") throw Error("missing receipt");
      setSent(true);
      setStatus("Сообщение принято. Номер заявки: " + result.receipt);
    } catch { setStatus("Отправку не подтвердили. Попробуйте ещё раз или позвоните."); }
    finally { setBusy(false); }
  }
  return <form className="request-form contacts-feedback" onSubmit={submit} method="post" action="/api/site/contact">
    <fieldset disabled={busy || sent}>
      <div className="form-row">
        <label>Имя<input name="name" autoComplete="name" maxLength={120} required /></label>
        <label>Телефон<input name="phone" type="tel" autoComplete="tel" maxLength={24} required /></label>
      </div>
      <label>Вопрос<textarea name="message" rows={3} maxLength={1000} required /></label>
      <input name="website" type="text" autoComplete="off" hidden tabIndex={-1} aria-hidden="true"/>
      <label className="consent"><input name="consent" type="checkbox" value="yes" required />Согласен на обработку данных для ответа на мой вопрос</label>
      <p className="consent-links"><Link href="/consent">Согласие</Link> · <Link href="/privacy">Политика</Link></p>
      <button className="button button-dark" type="submit">{busy ? "Отправляем…" : "Отправить вопрос"}</button>
    </fieldset>
    <p role="status" aria-live="polite">{status}</p>
  </form>;
}
