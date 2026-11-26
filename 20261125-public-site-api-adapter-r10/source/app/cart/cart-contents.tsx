"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import catalogData from "../catalog/catalog-products.json";
import { readCart, saveCart, type CartLine } from "../catalog/cart-storage";
import { useSiteCatalog } from "../site-catalog";
import { buildSiteCheckout, canonicalUnitForDisplay, clearPendingIntakeKey, displayErpUnit, getPendingIntakeKey, hasUnresolvedCartLines, matchesPublishedVariant } from "../../lib/site-checkout";
import { cartQuantityAtMinimum, cartQuantityStep, changeCartQuantity } from "./cart-quantity";
import styles from "../catalog/catalog.module.css";

const productsBySku = new Map(catalogData.products.map((product) => [product.sku, product]));

function formatQuantity(value: number) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 }).format(value);
}

function formatRequestedQuantity(value: number) {
  return new Intl.NumberFormat("ru-RU", { useGrouping: false, maximumFractionDigits: 9 }).format(value);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function checkoutSummary(cart: CartLine[], note: string) {
  const quantities = cart.map((line) => {
    const product = productsBySku.get(line.sku);
    const title = line.title.trim() || product?.title || line.sku;
    const variant = [title, line.dimensions, line.length, line.grade && `сорт ${line.grade}`].filter(Boolean).join(" · ");
    const options = [...line.finishes, line.color && `цвет ${line.color}`].filter(Boolean).join(", ");
    const estimate = product?.kind === "timber" && Math.abs(line.roundedQuantity - line.quantity) > 0.000001
      ? `; ориентир по целым доскам: ${formatRequestedQuantity(line.roundedQuantity)} ${line.unit}`
      : "";
    return `${line.sku}: ${variant}; запрос ${formatRequestedQuantity(line.quantity)} ${line.unit}${estimate}${options ? `; отделка/цвет: ${options}` : ""}`;
  });
  return [quantities.join("; "), note.trim()].filter(Boolean).join(". ");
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
    if (feed.status !== "fresh") return "verification" as const;
    if (cart.some((line) => {
      const product = productsBySku.get(line.sku);
      const item = feed.itemsBySku.get(line.sku);
      return !product || !item || !matchesPublishedVariant(item, product)
        || canonicalUnitForDisplay(item, product, line.unit) === null;
    })) return "verification" as const;
    if (feed.status === "fresh" && cart.some((line) => {
      const item = feed.itemsBySku.get(line.sku);
      return item && line.unit !== "пог. м" && Number(line.quantity) > Number(item.quantity.available);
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

    const checkout = buildSiteCheckout(cart, feed.status, feed.itemsBySku, productsBySku);
    const items = checkout.items;
    if (hasUnresolvedCartLines(cart.length, checkout)) {
      setStatus("Не удалось проверить позиции по актуальному каталогу. Корзина сохранена; заявка с позициями не отправлена. Попробуйте позже или свяжитесь с менеджером.");
      setStatusError(true);
      return;
    }
    if (items.length > 20) {
      setStatus("В одной заявке можно передать не более 20 разных позиций.");
      setStatusError(true);
      return;
    }

    const summary = checkoutSummary(cart, "");
    const message = checkout.managerInquiry
      ? [`Менеджеру: проверить соответствие позиции и единицу измерения. ${summary}`, note.trim()].filter(Boolean).join(". ")
      : note.trim();
    if (message.length > 2000) {
      setStatus("Сократите комментарий: описание корзины превышает лимит формы.");
      setStatusError(true);
      return;
    }
    const payload = {
      purpose: checkout.purpose,
      contact: { name: displayName, ...(phone ? { phone } : {}), ...(email ? { email } : {}) },
      consent: { accepted: true, version: feed.consentVersion },
      ...(message ? { message } : {}),
      items,
    };

    setSending(true);
    setStatus("Отправляем заявку…");
    setStatusError(false);
    try {
      const idempotencyKey = getPendingIntakeKey(window.sessionStorage, () => crypto.randomUUID());
      const response = await fetch("/api/site/intake", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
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
      const validReceipt = saved.order_intake_created === true
        && typeof saved.receipt_id === "string" && saved.receipt_id.length > 0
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
          ? "Заявка сохранена на платформе и передана в CRM для проверки единицы и количества. Это не заказ и не резерв."
          : result.shortage
            ? "Заявка сохранена на платформе и передана в CRM; менеджер проверит возможность поставки. Это не заказ и не резерв."
            : "Заявка сохранена на платформе и передана в CRM. Это не подтверждение заказа и не резерв." );
      setStatusError(false);
      if (result.mode === "live") setCart([]);
      clearPendingIntakeKey(window.sessionStorage);
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      setStatus(code === "idempotency_payload_conflict"
        ? "Этот ключ уже связан с другой версией заявки. Повтор заблокирован, чтобы не создать дубль; свяжитесь с менеджером."
        : code || "Не удалось подтвердить отправку. Повторите позже с теми же данными.");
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
                const product = productsBySku.get(line.sku);
                const title = line.title.trim() || product?.title || line.sku;
                const step = cartQuantityStep(line, product);
                const decreaseDisabled = cartQuantityAtMinimum(line, product);
                const showNumbers = Boolean(item && product && matchesPublishedVariant(item, product)
                  && canonicalUnitForDisplay(item, product, line.unit));
                return (
                  <li key={line.id}>
                    <div>
                      <strong>{title}</strong>
                      <span>{[line.dimensions, line.length, line.grade && `Сорт ${line.grade}`, line.sku].filter(Boolean).join(" · ")}</span>
                      <span>Запрос: {formatQuantity(line.quantity)} {line.unit}</span>
                      {showNumbers && item && <span>Цена: {new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(Number(item.price.amount_rub))} ₽ / {displayErpUnit(item.price.basis_unit)} · Доступно: {item.quantity.available} {displayErpUnit(item.quantity.unit)}</span>}
                      {line.unit === "пог. м" && <span>Погонный запрос менеджер сверит с базовой единицей ERP.</span>}
                      {!showNumbers && line.unit !== "пог. м" && feed.status === "fresh" && <span>Единицу и наличие уточнит менеджер.</span>}
                      {line.finishes.length > 0 && <span>Отделка: {line.finishes.join(", ")}{line.color ? ` · цвет: ${line.color}` : ""}</span>}
                    </div>
                    <div className={styles.cartQuantityControls} role="group" aria-label={`Количество: ${title}`}>
                      <button className={styles.cartQuantityButton} type="button" aria-label={`Уменьшить количество: ${title}`} disabled={decreaseDisabled} onClick={() => setCart((current) => current.map((item) => item.id === line.id ? changeCartQuantity(item, -1, product) : item))}>−</button>
                      <output className={styles.cartQuantityValue} aria-label="Ориентир по целым доскам">≈ {formatQuantity(line.roundedQuantity)} {line.unit}</output>
                      <button className={styles.cartQuantityButton} type="button" aria-label={`Увеличить количество: ${title}`} disabled={step === null} onClick={() => setCart((current) => current.map((item) => item.id === line.id ? changeCartQuantity(item, 1, product) : item))}>+</button>
                      <button className={styles.cartRemoveButton} type="button" aria-label={`Удалить ${title} из корзины`} onClick={() => setCart((current) => current.filter((item) => item.id !== line.id))}>×</button>
                    </div>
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
