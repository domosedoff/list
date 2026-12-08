"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export function PickupMap({ src }: { src: string }) {
  return <iframe className="contacts-map" src={src} title="Склад Лиственницы на 41-м км МКАД, Яндекс Карты"
    referrerPolicy="no-referrer" loading="eager" />;
}

export function ContactFeedback({ config, phone }: { config: { version: string; endpoint: string } | null; phone: { href: string; label: string } }) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [key, setKey] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!config || busy || sent) return;
    const values = new FormData(event.currentTarget);
    const id = key || crypto.randomUUID();
    setKey(id);
    setBusy(true);
    setStatus("");
    try {
      const response = await fetch(config.endpoint, {
        method: "POST", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(10000),
        headers: { "content-type": "application/json", "idempotency-key": id },
        body: JSON.stringify({ name: values.get("name"), phone: values.get("phone"), message: values.get("message"),
          website: values.get("website"), consentAccepted: values.get("consent") === "yes", consentVersion: config.version }),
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
  return <form className="request-form contacts-feedback" onSubmit={submit} method="post" action={config?.endpoint ?? "/api/site/contact"}>
    <fieldset disabled={!config || busy || sent}>
      <div className="form-row">
        <label>Имя<input name="name" autoComplete="name" maxLength={120} required /></label>
        <label>Телефон<input name="phone" type="tel" autoComplete="tel" maxLength={24} required /></label>
      </div>
      <label>Вопрос<textarea name="message" rows={3} maxLength={1000} required /></label>
      <input name="website" type="text" autoComplete="off" hidden tabIndex={-1} aria-hidden="true"/>
      <label className="consent"><input name="consent" type="checkbox" value="yes" required />Согласен на обработку данных для ответа на мой вопрос</label>
      {config && <p className="consent-links"><Link href="/consent">Согласие</Link> · <Link href="/privacy">Политика</Link></p>}
      <button className="button button-dark" type="submit">{busy ? "Отправляем…" : "Отправить вопрос"}</button>
    </fieldset>
    {!config && <p>Отправка пока не подключена. Свяжитесь с нами по телефону <a href={phone.href}>{phone.label}</a>.</p>}
    <p role="status" aria-live="polite">{status}</p>
  </form>;
}
