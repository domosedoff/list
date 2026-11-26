"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { readCart, saveCart, type CartLine } from "../catalog/cart-storage";
import { useSiteCatalog } from "../site-catalog";
import styles from "../catalog/catalog.module.css";

type CheckoutItem = {
  sku: string;
  grade: string | null;
  quantity_input: { mode: "base_unit" | "manager_verification"; quantity: number; unit: string };
  finishes: string[];
  color: string;
};

function formatQuantity(value: number) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 }).format(value);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function makeCheckoutItems(cart: CartLine[]): CheckoutItem[] {
  const skuOptions = new Map<string, string>();
  const grouped = new Map<string, CheckoutItem>();
  for (const line of cart) {
    const mode = line.unit === "пог. м" ? "manager_verification" : "base_unit";
    const unit = line.unit === "пог. м" ? "linear_m" : line.unit;
    const options = { grade: line.grade || null, finishes: line.finishes, color: line.color };
    const optionsKey = JSON.stringify(options);
    const requestOptionsKey = JSON.stringify([mode, unit, optionsKey]);
    const previousOptions = skuOptions.get(line.sku);
    if (previousOptions !== undefined && previousOptions !== requestOptionsKey) {
      throw new Error("Одна позиция добавлена с разной единицей или отделкой. Разделите её на отдельные заявки, чтобы пожелания не смешались.");
    }
    skuOptions.set(line.sku, requestOptionsKey);
    const groupKey = JSON.stringify([line.sku, mode, unit, optionsKey]);
    const previous = grouped.get(groupKey);
    if (previous) previous.quantity_input.quantity += line.quantity;
    else grouped.set(groupKey, {
      sku: line.sku,
      grade: line.grade || null,
      quantity_input: { mode, quantity: line.quantity, unit },
      finishes: line.finishes,
      color: line.color,
    });
  }
  return [...grouped.values()];
}

function checkoutSummary(cart: CartLine[], note: string) {
  const quantities = cart.map((line) => {
    const requested = `${formatQuantity(line.quantity)} ${line.unit}`;
    const rounded = `${formatQuantity(line.roundedQuantity)} ${line.unit}`;
    return line.unit === "пог. м" && line.roundedQuantity !== line.quantity
      ? `${line.sku}: введено ${requested}, после округления по длине ${rounded}`
      : `${line.sku}: ${requested}`;
  });
  return [quantities.join("; "), note.trim()].filter(Boolean).join(". ");
}

function checkoutKey(payload: unknown): Promise<{ fingerprint: string; key: string }> {
  const serialized = JSON.stringify(payload);
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(serialized)).then((digest) => {
    const fingerprint = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    const storageKey = "listvennitsa-pending-intake-v1";
    try {
      const previous = JSON.parse(window.sessionStorage.getItem(storageKey) || "null") as { fingerprint?: string; key?: string } | null;
      if (previous?.fingerprint === fingerprint && typeof previous.key === "string") return { fingerprint, key: previous.key };
      const key = crypto.randomUUID();
      window.sessionStorage.setItem(storageKey, JSON.stringify({ fingerprint, key }));
      return { fingerprint, key };
    } catch {
      return { fingerprint, key: crypto.randomUUID() };
    }
  });
}

export default function CartContents() {
  const feed = useSiteCatalog();
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartReady, setCartReady] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState("");
  const [statusError, setStatusError] = useState(false);
  const [receipt, setReceipt] = useState<{ mode: "live" | "synthetic"; id: string; replayed: boolean; shortage: boolean | null; verification: boolean } | null>(null);

  useEffect(() => {
    setCart(readCart());
    setCartReady(true);
  }, []);

  useEffect(() => {
    if (cartReady) saveCart(cart);
  }, [cart, cartReady]);

  const assessment = useMemo(() => {
    if (feed.status === "stale") return "stale" as const;
    if (feed.status === "error") return "unavailable" as const;
    if (cart.some((line) => line.unit === "пог. м")) return "verification" as const;
    if (feed.status === "fresh" && cart.some((line) => {
      const item = feed.itemsBySku.get(line.sku);
      return item && item.quantity.unit === line.unit && Number(line.quantity) > Number(item.quantity.available);
    })) return "shortage" as const;
    return "standard" as const;
  }, [cart, feed.itemsBySku, feed.status]);

  function openCheckout() {
    setStatus("");
    setStatusError(false);
    setReceipt(null);
    setModalOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    if (!feed.consentVersion) {
      setStatus("Форма ещё не подключена к утверждённому профилю сайта. Заявка не отправлена.");
      setStatusError(true);
      return;
    }

    let items: CheckoutItem[];
    try {
      items = makeCheckoutItems(cart);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Проверьте состав корзины.");
      setStatusError(true);
      return;
    }
    if (items.length > 20) {
      setStatus("В одной заявке можно передать не более 20 разных позиций.");
      setStatusError(true);
      return;
    }

    const message = checkoutSummary(cart, note);
    if (message.length > 2000) {
      setStatus("Сократите комментарий: описание корзины превышает лимит формы.");
      setStatusError(true);
      return;
    }
    const payload = {
      purpose: "product_request",
      contact: { name: displayName, ...(phone ? { phone } : {}), ...(email ? { email } : {}) },
      consent: { accepted: true, version: feed.consentVersion },
      ...(message ? { message } : {}),
      items,
    };

    setSending(true);
    setStatus("Отправляем заявку…");
    setStatusError(false);
    try {
      const pending = await checkoutKey(payload);
      const response = await fetch("/api/site/intake", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "content-type": "application/json", "idempotency-key": pending.key },
        body: JSON.stringify(payload),
      });
      const value: unknown = await response.json();
      if (!response.ok || !isPlainRecord(value) || !isPlainRecord(value.receipt)
        || (value.mode !== "live" && value.mode !== "synthetic")) {
        const code = isPlainRecord(value) && typeof value.error === "string" ? value.error : "intake_unavailable";
        const messages: Record<string, string> = {
          idempotency_payload_conflict: "Этот ключ уже использован с другим содержимым. Проверьте заявку и отправьте её заново.",
          integration_disabled: "Подключение CRM пока выключено. Заявка не отправлена.",
          publication_mapping_unavailable: "Каталог ещё не сопоставлен с ERP. Заявка не отправлена.",
          publication_not_found: "Профиль публикации сайта ещё не настроен. Заявка не отправлена.",
          catalog_snapshot_stale: "Платформа не смогла подтвердить актуальный снимок. Заявка не подтверждена; повторите отправку с теми же данными позже.",
          rate_limited: "Слишком частые отправки. Подождите и повторите с теми же данными.",
        };
        throw new Error(messages[code] || "Не удалось подтвердить отправку. Заявка не считается принятой; повторите позже с теми же данными.");
      }
      const saved = value.receipt;
      const validReceipt = typeof saved.receipt_id === "string" && saved.receipt_id.length > 0
        && typeof saved.replayed === "boolean" && saved.order_created === false && saved.reservation_created === false
        && ((saved.status === "request_received" && saved.shortage === false && saved.verification_required === false)
          || (saved.status === "shortage_request_received" && saved.shortage === true && saved.verification_required === false)
          || (saved.status === "verification_request_received" && saved.shortage === null && saved.verification_required === true));
      if (!validReceipt) throw new Error("Ответ платформы не содержит подтверждённую квитанцию. Проверьте заявку по тому же ключу отправки.");

      const result = {
        mode: value.mode as "live" | "synthetic",
        id: saved.receipt_id as string,
        replayed: saved.replayed as boolean,
        shortage: saved.shortage as boolean | null,
        verification: saved.verification_required as boolean,
      };
      setReceipt(result);
      setStatus(result.mode === "synthetic"
        ? "Локальная проверка пройдена. Синтетическая квитанция; CRM-сделка не создавалась."
        : result.verification
          ? "Заявка принята в CRM для проверки единицы и количества. Это не заказ и не резерв."
          : result.shortage
            ? "Заявка принята в CRM; менеджер проверит возможность поставки. Это не заказ и не резерв."
            : "Заявка принята в CRM. Это не подтверждение заказа и не резерв." );
      setStatusError(false);
      if (result.mode === "live") setCart([]);
      try { window.sessionStorage.removeItem("listvennitsa-pending-intake-v1"); } catch { /* optional */ }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Не удалось подтвердить отправку. Повторите позже с теми же данными.");
      setStatusError(true);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className={styles.cartPage}>
      <div className={styles.cartHeading}>
        <h1 className={styles.cartPageTitle}>Корзина</h1>
        <span>Позиций: {cart.length}</span>
        {cart.length > 0 && <button type="button" onClick={() => setCart([])}>Очистить</button>}
      </div>

      {feed.mode === "synthetic" && <p className={styles.syntheticBanner} role="status">ЛОКАЛЬНЫЙ ТЕСТ: цена, остаток и ответ формы синтетические. CRM-сделка и ERP-операции не создаются.</p>}
      {feed.status === "stale" && <p className={styles.feedBanner} role="status">Снимок каталога устарел. Числа цены и наличия скрыты.</p>}
      {feed.status === "error" && <p className={styles.feedBanner} role="status">Синхронизация ERP недоступна. Числа цены и наличия скрыты.</p>}

      <section className={styles.cart} aria-label="Состав корзины">
        {cart.length ? (
          <>
            <ul className={styles.cartList}>
              {cart.map((line) => {
                const item = feed.status === "fresh" ? feed.itemsBySku.get(line.sku) : undefined;
                const showNumbers = Boolean(item && line.unit !== "пог. м" && item.quantity.unit === line.unit);
                return (
                  <li key={line.id}>
                    <div>
                      <strong>{line.title}</strong>
                      <span>{[line.dimensions, line.length, line.grade && `Сорт ${line.grade}`, line.sku].filter(Boolean).join(" · ")}</span>
                      <span>К заказу: {formatQuantity(line.roundedQuantity)} {line.unit}</span>
                      {showNumbers && item && <span>Цена: {new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(Number(item.price.amount_rub))} ₽ / {item.price.basis_unit} · Доступно: {item.quantity.available} {item.quantity.unit}</span>}
                      {line.unit === "пог. м" && <span>Погонный запрос менеджер сверит с базовой единицей ERP.</span>}
                      {line.finishes.length > 0 && <span>Отделка: {line.finishes.join(", ")}{line.color ? ` · цвет: ${line.color}` : ""}</span>}
                    </div>
                    <button type="button" aria-label={`Удалить ${line.title} из корзины`} onClick={() => setCart((current) => current.filter((item) => item.id !== line.id))}>Удалить</button>
                  </li>
                );
              })}
            </ul>
            <p className={styles.cartNote}>
              {feed.mode === "synthetic"
                ? "Локальный тест: отправка не создаёт CRM-заявку."
                : feed.mode === "live"
                  ? "Отправка создаёт CRM-заявку для менеджера."
                  : "Подключение CRM ещё не настроено; заявка не отправлена."} Заказ и резерв ERP автоматически не создаются.
            </p>
            <button className={styles.checkoutOpenButton} type="button" onClick={openCheckout}>Оставить заявку менеджеру</button>
          </>
        ) : (
          <p className={styles.emptyCart}>Пока пусто. Выберите материал в каталоге.</p>
        )}
      </section>

      <Link className={styles.cartBackLink} href="/catalog">← Вернуться в каталог</Link>

      {modalOpen && (
        <div className={styles.checkoutOverlay} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !sending) setModalOpen(false); }}>
          <section className={styles.checkoutDialog} role="dialog" aria-modal="true" aria-labelledby="checkout-title">
            {receipt ? (
              <>
                <h2 id="checkout-title">Заявка обработана</h2>
                <p>{status}</p>
                <p className={styles.cartNote}>Квитанция: {receipt.id}{receipt.replayed ? " · повторный ответ на ту же отправку" : ""}</p>
                {receipt.mode === "synthetic" && <p className={styles.syntheticBanner}>Локальная симуляция: реальная CRM-сделка не создавалась.</p>}
                <div className={styles.checkoutButtons}><button type="button" onClick={() => setModalOpen(false)}>Готово</button></div>
              </>
            ) : (
              <>
                <h2 id="checkout-title">Заявка менеджеру</h2>
                <p>{assessment === "shortage"
                  ? "Запрошенный объём выше доступного по последнему снимку. Оставьте контакты: менеджер проверит поставку."
                  : assessment === "verification"
                    ? "Погонные метры не сравниваются с ERP-остатком в м². Менеджер подтвердит количество и доступность."
                    : assessment === "stale" || assessment === "unavailable"
                      ? "Актуальность цены и остатка сейчас не подтверждена. Менеджер проверит позиции после получения заявки."
                      : "Менеджер свяжется с вами и подтвердит условия. Заявка не создаёт заказ или резерв."}</p>
                {feed.mode === "synthetic" && <p className={styles.syntheticBanner}>Только локальный тест: этот экран не создаёт CRM-сделку.</p>}
                <form className={styles.checkoutForm} onSubmit={handleSubmit}>
                  <label>Имя<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={120} autoComplete="name" required /></label>
                  <label>Телефон<input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={40} autoComplete="tel" inputMode="tel" /></label>
                  <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} autoComplete="email" /></label>
                  <label>Комментарий<textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={800} rows={3} /></label>
                  <label className={styles.checkoutConsent}>
                    <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required />
                    <span>Согласен на обработку персональных данных для ответа на заявку.</span>
                  </label>
                  <p className={styles.checkoutLinks}><Link href="/consent">Текст согласия</Link><Link href="/privacy">Политика обработки данных</Link></p>
                  <div className={styles.checkoutButtons}>
                    <button type="submit" disabled={sending || cart.length === 0 || (!phone.trim() && !email.trim()) || !consent}>{sending ? "Отправка…" : "Отправить заявку"}</button>
                    <button className={styles.secondaryButton} type="button" disabled={sending} onClick={() => setModalOpen(false)}>Закрыть</button>
                  </div>
                  <p className={`${styles.checkoutStatus}${statusError ? ` ${styles.checkoutStatusError}` : ""}`} role="status" aria-live="polite">{status}</p>
                </form>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
