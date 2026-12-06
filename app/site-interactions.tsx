"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { businessPhone } from "../lib/business-phone";

export function SiteHeader({ phone = businessPhone, logo, requestLabel = "Запросить подбор" }: {
  phone?: typeof businessPhone; logo?: string; requestLabel?: string;
} = {}) {
  const [open, setOpen] = useState(false);

  return (
    <header className="site-header">
      <div className="header-inner">
        <Link className="brand brand-header" href="/" aria-label="Лиственница — на главную" onClick={() => setOpen(false)}>
          <Image className="brand-logo" src={logo ?? "/images/tonles-logo-slogan-header.svg"} alt="" width={624} height={216} unoptimized />
        </Link>
        <a className="business-phone header-phone" href={phone.href}>{phone.label}</a>
        <button className="menu-toggle" type="button" aria-expanded={open} aria-controls="main-nav" aria-label={open ? "Закрыть меню" : "Открыть меню"} onClick={() => setOpen(!open)}>
          <span></span><span></span>
        </button>
        <nav className={`main-nav${open ? " is-open" : ""}`} id="main-nav" aria-label="Основная навигация">
          <Link href="/catalog" onClick={() => setOpen(false)}>Каталог</Link>
          <Link href="/finishing" onClick={() => setOpen(false)}>Отделка</Link>
          <Link href="/delivery" onClick={() => setOpen(false)}>Доставка</Link>
          <Link href="/contacts" onClick={() => setOpen(false)}>Контакты</Link>
          <Link href="/cart" onClick={() => setOpen(false)}>Корзина</Link>
          <Link className="nav-cta" href="/request" onClick={() => setOpen(false)}>{requestLabel}</Link>
        </nav>
      </div>
    </header>
  );
}

export function CookieNotice() {
  const [visible, setVisible] = useState(true);

  if (!visible) return null;

  return (
    <aside className="cookie-notice" aria-label="Информация о данных и cookie">
      <div className="cookie-notice-copy">
        <strong>Данные и cookie</strong>
        <p>Сайт может использовать технические cookie для работы; аналитика и реклама в этой версии не подключены.</p>
      </div>
      <div className="cookie-notice-actions">
        <Link href="/privacy">Подробнее</Link>
        <button type="button" onClick={() => setVisible(false)} aria-label="Скрыть уведомление о cookie">Понятно</button>
      </div>
    </aside>
  );
}

export function DeliveryCalculator({ rate }: { rate: number | null }) {
  const [distance, setDistance] = useState("");
  const km = Number(distance);
  const amount = rate && rate > 0 && km > 0 ? Math.round(km * rate) : null;
  const formatted = amount === null ? "Уточнить у менеджера" : `${new Intl.NumberFormat("ru-RU").format(amount)} ₽`;

  return (
    <div className="delivery-card">
      <div className="delivery-card-head"><span className="route-icon" aria-hidden="true">↗</span><div><strong>Предварительный расчёт</strong><small>От склада 41-й км до адреса доставки</small></div></div>
      <label htmlFor="distance">Расстояние от склада, км</label>
      <div className="distance-input-wrap"><input id="distance" name="distance" type="number" min="1" step="1" inputMode="numeric" placeholder="Например, 35" value={distance} onChange={(event) => setDistance(event.target.value)} /><span>км</span></div>
      <div className={`delivery-result${amount !== null ? " has-estimate" : ""}`} aria-live="polite"><span>Стоимость</span><strong>{formatted}</strong></div>
      <p className="delivery-disclaimer">Укажите расстояние — менеджер подтвердит маршрут и стоимость доставки.</p>
    </div>
  );
}

export function RequestForm() {
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("category") || "";
    if (["Пиломатериалы", "Планкен и фасад", "Терраса", "Террасные решения", "Отделка"].includes(requested)) {
      setCategory(requested);
    }
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("Заявка не отправлена: подключение к CRM ещё не настроено; остатки не изменены.");
  }

  return (
    <form className="request-form" id="request-form" onSubmit={handleSubmit}>
      <div className="form-row">
        <label>Имя <span>(необязательно)</span><input name="name" autoComplete="name" placeholder="Как к вам обращаться" /></label>
        <label>Телефон <span>*</span><input name="phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="+7 ___ ___-__-__" required /></label>
      </div>
      <label>Что подбираем?
        <select name="category" id="category-select" value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">Выберите направление</option>
          <option>Пиломатериалы</option><option>Планкен и фасад</option><option>Терраса</option><option>Террасные решения</option><option>Отделка</option><option>Другое</option>
        </select>
      </label>
      <label>Параметры, длина или вопрос<textarea name="details" rows={3} placeholder="Например: нужна доска такой-то длины, с маслом такого-то цвета" /></label>
      <div className="consent-block">
        <label className="consent" htmlFor="personal-data-consent">
          <input id="personal-data-consent" type="checkbox" name="personalDataConsent" value="yes" required />
          <span>Даю отдельное согласие на обработку персональных данных, чтобы менеджер мог ответить на мой запрос и связаться со мной.</span>
        </label>
        <p className="consent-links"><Link href="/consent">Текст согласия</Link><span aria-hidden="true">·</span><Link href="/privacy">Политика обработки данных и cookie</Link></p>
      </div>
      <button className="button button-accent" type="submit">Подготовить заявку</button>
      <p className="form-status" role="status" aria-live="polite">{status}</p>
      <p className="form-local-note">На тестовом сайте форма пока не отправляет данные в CRM и не резервирует остатки.</p>
    </form>
  );
}
