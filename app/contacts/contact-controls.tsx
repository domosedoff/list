"use client";

import Link from "next/link";
import { useSiteCatalog } from "../site-catalog";
import { displayCategory, familyName, isPublicCatalogCategory } from "../catalog/catalog-taxonomy";
import { useRef, useState, type FormEvent } from "react";

export function PickupMap({ src }: { src: string }) {
  return <iframe className="contacts-map" src={src} title="Склад Лиственницы на 41-м км МКАД, Яндекс Карты"
    referrerPolicy="no-referrer" loading="eager" />;
}

const materialCategories = [
  ["facade", "Фасад"],
  ["deck", "Терраса"],
  ["interior", "Интерьер"],
  ["false-beams", "Фальшбалки"],
  ["samples", "Образцы материалов"],
  ["other", "Другое / нужна помощь с выбором"],
] as const;

const taskFamilies: Record<string, readonly string[]> = {
  facade: ["Планкен", "Имитация бруса"],
  deck: ["Палубная / террасная доска", "Брусок", "Крепёж"],
  interior: ["Вагонка", "Рейка", "Имитация бруса", "Половая доска", "Паркет"],
  "false-beams": [],
};

export function ContactFeedback({ config, phone, category }: { config: { version: string; endpoint: string } | null; phone: { href: string; label: string }; category?: string }) {
  const initialCategory = materialCategories.find(([value]) => value === category)?.[0] ?? "";
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const requestKey = useRef("");
  const submitting = useRef(false);
  const [task, setTask] = useState<string>(initialCategory);
  const [material, setMaterial] = useState("");
  const feed = useSiteCatalog();
  const families = taskFamilies[task];
  const materials = feed.mode === "live" && feed.status === "fresh" && task
    ? [...new Set(feed.products.filter(({ category, kind }) => isPublicCatalogCategory(category)
        && (families ? families.includes(familyName(category)) : task !== "samples" || kind === "timber"))
      .map(({ category }) => displayCategory(category)))].sort((a, b) => a.localeCompare(b, "ru"))
    : [];

  function requestText(read: (key: string) => string) {
    const item = materialCategories.find(([value]) => value === read("category"));
    if (!item) return "";
    return [
      "Запрос расчёта стоимости: " + item[1],
      materials.includes(read("material")) && "Материал: " + read("material"),
      read("dimensions") && "Параметры: " + read("dimensions"),
      read("volume") && "Объём: " + read("volume"),
      read("details") && "Комментарий: " + read("details"),
    ].filter(Boolean).join("\n");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!config || submitting.current || sent) return;
    const values = new FormData(event.currentTarget);
    const read = (key: string) => String(values.get(key) ?? "").trim();
    const message = requestText(read);
    const consentAccepted = values.get("consent") === "yes";
    if (!message || !consentAccepted) {
      setStatus("Выберите материал или задачу и подтвердите согласие.");
      return;
    }
    if (Array.from(message).length > 1000) {
      setStatus("Сократите описание заявки до 1000 знаков.");
      return;
    }
    const id = requestKey.current || crypto.randomUUID();
    requestKey.current = id;
    submitting.current = true;
    setBusy(true);
    setStatus("");
    try {
      const response = await fetch(config.endpoint, {
        method: "POST", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(10000),
        headers: { "content-type": "application/json", "idempotency-key": id },
        body: JSON.stringify({ name: read("name"), phone: read("phone"), message,
          website: read("website"), consentAccepted, consentVersion: config.version }),
      });
      if (!response.ok) {
        if (response.status === 400 || response.status === 409) requestKey.current = "";
        setStatus("Не удалось отправить. Проверьте поля и попробуйте ещё раз.");
        return;
      }
      const result = await response.json();
      if (typeof result.receipt !== "string") throw Error("missing receipt");
      setSent(true);
      setStatus("Запрос на расчёт принят. Номер заявки: " + result.receipt);
    } catch { setStatus("Отправку не подтвердили. Попробуйте ещё раз или позвоните."); }
    finally { submitting.current = false; setBusy(false); }
  }
  const materialFields = <>
      <label>Задача<select name="category" value={task} onChange={(event) => { setTask(event.target.value); setMaterial(""); }} required>
        <option value="" disabled>Выберите задачу</option>
        {materialCategories.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
      </select></label>
      {task === "false-beams"
        ? <p>Фальшбалки изготавливаем под проект. Размеры и древесину подберёт менеджер.</p>
        : task && <label>Материал<select name="material" value={material} onChange={(event) => setMaterial(event.target.value)}>
          <option value="">Нужна помощь с выбором</option>
          {materials.map((option) => <option key={option}>{option}</option>)}
        </select></label>}
      {task && !materials.length && task !== "false-beams" && feed.status !== "loading"
        && <p>Список сейчас недоступен. Материал уточнит менеджер.</p>}
  </>;
  if (!config) return <div className="request-form contacts-feedback">
      {materialFields}
      <p>Онлайн-приём заявок пока недоступен. Для расчёта позвоните менеджеру.</p>
      <a className="button button-dark" href={phone.href}>Позвонить: {phone.label}</a>
  </div>;

  return <form className="request-form contacts-feedback" onSubmit={submit} method="post" action={config.endpoint}>
    <fieldset disabled={busy || sent}>
      <div className="form-row">
        <label>Имя<input name="name" autoComplete="name" maxLength={120} required /></label>
        <label>Телефон<input name="phone" type="tel" autoComplete="tel" maxLength={24} required /></label>
      </div>
      {materialFields}
      <label>Размеры, сорт или профиль (необязательно)<input name="dimensions" maxLength={120} /></label>
      <label>Примерный объём (необязательно)<input name="volume" placeholder="Например, 25 м²" maxLength={80} /></label>
      <label>Комментарий (необязательно)<textarea name="details" rows={3} maxLength={650} /></label>
      <input name="website" type="text" autoComplete="off" hidden tabIndex={-1} aria-hidden="true"/>
      <label className="consent"><input name="consent" type="checkbox" value="yes" required />Согласен на обработку данных для ответа на запрос расчёта</label>
      <p className="consent-links"><Link href="/consent">Согласие</Link> · <Link href="/privacy">Политика</Link></p>
      <button className="button button-dark" type="submit">{busy ? "Отправляем…" : "Оформить заявку"}</button>
    </fieldset>
    <p role="status" aria-live="polite">{status}</p>
  </form>;
}
