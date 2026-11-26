"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import catalogData from "../catalog/catalog-products.json";
import { isCartLine, readCart, saveCart, type CartLine } from "../catalog/cart-storage";
import { useSiteCatalog } from "../site-catalog";
import { buildSiteCheckout, canonicalUnitForDisplay, displayErpUnit, hasUnresolvedCartLines, matchesPublishedVariant } from "../../lib/site-checkout";
import { clearPendingIntake, pendingRetryNeedsReview, readPendingIntake, savePendingIntake, type PendingIntakeRecord, type PendingIntakeState } from "./pending-intake-storage";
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
  const [pending, setPending] = useState<PendingIntakeState>({ kind: "none" });
  const [pendingReady, setPendingReady] = useState(false);
  const [expiredRetryConfirmed, setExpiredRetryConfirmed] = useState(false);
  const [receipt, setReceipt] = useState<{ mode: "live" | "synthetic"; id: string; replayed: boolean; shortage: boolean | null; verification: boolean } | null>(null);
  const pendingLocked = pendingReady && pending.kind !== "none";
  const retryNeedsReview = pending.kind === "pending" && pendingRetryNeedsReview(pending.record);

  useEffect(() => {
    const savedPending = readPendingIntake(window.sessionStorage);
    setPending(savedPending);
    if (savedPending.kind === "pending") {
      setCart(savedPending.record.cart.filter(isCartLine));
      setDisplayName(savedPending.record.draft.contact.name);
      setPhone(savedPending.record.draft.contact.phone ?? "");
      setEmail(savedPending.record.draft.contact.email ?? "");
      setNote(savedPending.record.draft.message ?? "");
      setConsent(savedPending.record.draft.consent.accepted);
      setStatus("Найдена незавершённая отправка. Можно повторить только сохранённый запрос с тем же ключом.");
      setStatusError(true);
    } else {
      setCart(readCart());
    }
    setCartReady(true);
    setPendingReady(true);
  }, []);

  useEffect(() => {
    if (cartReady) saveCart(cart);
  }, [cart, cartReady]);

  const assessment = useMemo(() => {
    if (feed.status === "stale") return "stale" as const;
    if (feed.status === "error") return "unavailable" as const;
    if (feed.status !== "fresh") return "unresolved" as const;
    if (cart.some((line) => {
      const product = productsBySku.get(line.sku);
      const item = feed.itemsBySku.get(line.sku);
      if (!product || !item || !matchesPublishedVariant(item, product)) return true;
      if (product.kind === "timber" && line.unit === "пог. м") return false;
      return canonicalUnitForDisplay(item, product, line.unit) === null;
    })) return "unresolved" as const;
    if (cart.some((line) => line.unit === "пог. м")) return "manager_verification" as const;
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

  function abandonPendingIntake() {
    if (pending.kind !== "pending" && pending.kind !== "legacy" && pending.kind !== "invalid") return;
    const warning = pending.kind === "pending"
      ? "Предыдущая отправка могла быть принята. Удаление локальной копии не отменит её; новая заявка может создать отдельное обращение. Очистить сохранённый запрос?"
      : "Старая или повреждённая отправка могла быть принята. Удаление локального состояния не отменит её. Очистить и начать заново?";
    if (!window.confirm(warning)) return;
    try {
      clearPendingIntake(window.sessionStorage);
      setPending({ kind: "none" });
      setExpiredRetryConfirmed(false);
      setDisplayName("");
      setPhone("");
      setEmail("");
      setNote("");
      setConsent(false);
      setStatus("Локальная копия очищена. Это не отменило возможную ранее принятую заявку.");
      setStatusError(false);
    } catch {
      setStatus("Не удалось очистить локальную копию. Новая отправка заблокирована.");
      setStatusError(true);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || !pendingReady) return;
    if (pending.kind === "legacy") {
      setStatus("Найдена старая отправка без сохранённого текста запроса. Она могла быть принята; безопасный автоматический повтор невозможен. Свяжитесь с менеджером и не отправляйте ту же заявку заново.");
      setStatusError(true);
      return;
    }
    if (pending.kind === "invalid") {
      setStatus("Не удалось безопасно прочитать сохранённую отправку. Она могла быть принята; не создавайте новую заявку, пока менеджер не проверит её.");
      setStatusError(true);
      return;
    }
    const retrying = pending.kind === "pending";
    if (retrying && pendingRetryNeedsReview(pending.record) && !expiredRetryConfirmed) {
      setStatus("Прошло больше суток. Предыдущая отправка могла быть принята. Подтвердите повтор прежнего запроса с тем же ключом или свяжитесь с менеджером.");
      setStatusError(true);
      return;
    }
    if (!retrying && !feed.consentVersion) {
      setStatus("Форма ещё не подключена к утверждённому профилю сайта. Заявка не отправлена.");
      setStatusError(true);
      return;
    }

    let pendingRecord: PendingIntakeRecord;
    if (retrying) {
      pendingRecord = pending.record;
    } else {
      const checkout = buildSiteCheckout(cart, feed.status, feed.itemsBySku, productsBySku);
      const items = checkout.items;
      if (hasUnresolvedCartLines(cart.length, checkout)) {
        setStatus("Не удалось проверить позиции по актуальному каталогу. Корзина сохранена; заявка с позициями не отправлена. Проверьте наличие у менеджера.");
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
        consent: { accepted: true as const, version: feed.consentVersion! },
        ...(message ? { message } : {}),
        items,
      };
      try {
        pendingRecord = savePendingIntake(window.sessionStorage, payload, cart, () => crypto.randomUUID());
        setPending({ kind: "pending", record: pendingRecord });
      } catch (error) {
        const code = error instanceof Error ? error.message : "";
        setStatus(code === "legacy_pending_without_snapshot"
          ? "Есть старая отправка без сохранённого текста. Она могла быть принята; сначала свяжитесь с менеджером."
          : "Не удалось надёжно сохранить запрос в этой вкладке. Отправка не выполнена.");
        setStatusError(true);
        return;
      }
    }

    setSending(true);
    setStatus(retrying ? "Повторяем прежнюю отправку с тем же ключом и сохранённым текстом…" : "Отправляем заявку…");
    setStatusError(false);
    try {
      const response = await fetch("/api/site/intake", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "content-type": "application/json", "idempotency-key": pendingRecord.key },
        body: pendingRecord.body,
      });
      const value: unknown = await response.json();
      if (!response.ok || !isPlainRecord(value) || !isPlainRecord(value.receipt)
        || (value.mode !== "live" && value.mode !== "synthetic")) {
        const code = isPlainRecord(value) && typeof value.error === "string" ? value.error : "intake_unavailable";
        const messages: Record<string, string> = {
          idempotency_payload_conflict: "Платформа сообщила, что ключ связан с другим содержимым. Сохранённый запрос не изменён; не создавайте новую заявку до проверки менеджером.",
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
      try {
        clearPendingIntake(window.sessionStorage);
        setPending({ kind: "none" });
        setExpiredRetryConfirmed(false);
      } catch {
        setPending({ kind: "none" });
        setStatus("Квитанция получена: заявка записана. Не удалось удалить временную копию из браузера; закройте эту вкладку после проверки квитанции.");
      }
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      setStatus(code === "idempotency_payload_conflict"
        ? "Сохранённый ключ конфликтует с уже записанным содержимым. Запрос не изменён, новый ключ не создан; свяжитесь с менеджером, чтобы проверить, принята ли прежняя заявка."
        : code || "Ответ не получен. Заявка могла быть принята; повторите только эту же отправку — сохранённые данные и ключ останутся прежними.");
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
        {cart.length > 0 && <button type="button" disabled={pendingLocked} onClick={() => setCart([])}>Очистить</button>}
      </div>

      {feed.mode === "synthetic" && <p className={styles.syntheticBanner} role="status">ЛОКАЛЬНЫЙ ТЕСТ: цена, остаток и ответ формы синтетические. CRM-сделка и ERP-операции не создаются.</p>}
      {feed.status === "stale" && <p className={styles.feedBanner} role="status">Снимок каталога устарел. Числа цены и наличия скрыты.</p>}
      {feed.status === "error" && <p className={styles.feedBanner} role="status">Синхронизация ERP недоступна. Числа цены и наличия скрыты.</p>}
      {pending.kind === "pending" && <div className={styles.feedBanner} role="status">
        <p>{retryNeedsReview
          ? "Открытая отправка старше суток. Она могла быть принята; автоматический новый запрос не создаётся. Повтор будет использовать тот же ключ и точное сохранённое тело."
          : "Есть незавершённая отправка. После сетевого сбоя можно повторить тот же запрос с тем же ключом; пока квитанции нет, CRM-запись не подтверждена."}</p>
        <p>Тело запроса и контактные данные временно хранятся в sessionStorage этой вкладки до квитанции или явной очистки. При закрытии/восстановлении сессии браузера сохранность может зависеть от браузера.</p>
        <div className={styles.checkoutButtons}>
          <button type="button" disabled={sending} onClick={openCheckout}>{retryNeedsReview ? "Проверить прежнюю отправку" : "Продолжить прежнюю отправку"}</button>
          <button className={styles.secondaryButton} type="button" disabled={sending} onClick={abandonPendingIntake}>Забыть сохранённую отправку…</button>
        </div>
      </div>}
      {(pending.kind === "legacy" || pending.kind === "invalid") && <p className={styles.feedBanner} role="alert">
        Предыдущая отправка могла быть принята, но её текст нельзя безопасно восстановить. Не отправляйте заявку заново до проверки менеджером.
        <button type="button" disabled={sending} onClick={abandonPendingIntake}>Забыть сохранённую отправку…</button>
      </p>}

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
                      {line.unit === "пог. м" && <span>Погонные метры не сравниваются с остатком ERP в м². Проверка менеджером возможна только после квитанции платформы.</span>}
                      {!showNumbers && line.unit !== "пог. м" && feed.status === "fresh" && <span>Единицу и наличие подтвердить не удалось. Позиция не отправится без точного сопоставления.</span>}
                      {line.finishes.length > 0 && <span>Отделка: {line.finishes.join(", ")}{line.color ? ` · цвет: ${line.color}` : ""}</span>}
                    </div>
                    <div className={styles.cartQuantityControls} role="group" aria-label={`Количество: ${title}`}>
                      <button className={styles.cartQuantityButton} type="button" aria-label={`Уменьшить количество: ${title}`} disabled={pendingLocked || decreaseDisabled} onClick={() => setCart((current) => current.map((item) => item.id === line.id ? changeCartQuantity(item, -1, product) : item))}>−</button>
                      <output className={styles.cartQuantityValue} aria-label="Ориентир по целым доскам">≈ {formatQuantity(line.roundedQuantity)} {line.unit}</output>
                      <button className={styles.cartQuantityButton} type="button" aria-label={`Увеличить количество: ${title}`} disabled={pendingLocked || step === null} onClick={() => setCart((current) => current.map((item) => item.id === line.id ? changeCartQuantity(item, 1, product) : item))}>+</button>
                      <button className={styles.cartRemoveButton} type="button" aria-label={`Удалить ${title} из корзины`} disabled={pendingLocked} onClick={() => setCart((current) => current.filter((item) => item.id !== line.id))}>×</button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className={styles.cartNote}>
              {pending.kind !== "none"
                ? "Сохранённая отправка не изменяется до квитанции или явной очистки; новую отправку с другим ключом автоматически не создаём."
                : feed.mode === "synthetic"
                ? "Локальный тест: отправка не создаёт CRM-заявку."
                : feed.mode === "live"
                  ? "Заявка ещё не отправлена; она считается принятой только после квитанции платформы."
                  : "Подключение CRM ещё не настроено; заявка не отправлена."} Заказ и резерв ERP автоматически не создаются.
            </p>
            <button className={styles.checkoutOpenButton} type="button" disabled={pending.kind === "legacy" || pending.kind === "invalid"} onClick={openCheckout}>{pending.kind === "pending" ? "Продолжить прежнюю отправку" : "Оставить заявку менеджеру"}</button>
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
                <h2 id="checkout-title">{pending.kind === "pending" ? "Продолжить прежнюю отправку" : "Заявка менеджеру"}</h2>
                <p>{pending.kind === "pending"
                  ? "Повтор использует сохранённый текст и тот же ключ. Если первая отправка уже принята, платформа должна вернуть прежнюю квитанцию без второй сделки; если ответ ещё не получен, новый ключ не создаётся."
                  : pending.kind === "legacy" || pending.kind === "invalid"
                    ? "Нельзя восстановить исходные данные отправки. Она могла быть принята; автоматическая отправка заблокирована, обратитесь к менеджеру."
                    : assessment === "shortage"
                  ? "Запрошенный объём выше доступного по последнему снимку. После успешной отправки менеджер проверит возможность поставки."
                  : assessment === "manager_verification"
                    ? "Погонные метры не сравниваются с ERP-остатком в м². После успешной отправки и квитанции менеджер сможет проверить количество и доступность."
                    : assessment === "unresolved"
                      ? "Сопоставление позиции или единицы не подтверждено. Сайт не отправит товарную строку; корзина останется в этой вкладке."
                    : assessment === "stale" || assessment === "unavailable"
                      ? "Актуальность цены и остатка не подтверждена. Сайт не отправит товарные позиции до проверки каталога; корзина остаётся в этом браузере."
                      : "После успешной отправки менеджер свяжется с вами и подтвердит условия. Заявка не создаёт заказ или резерв."}</p>
                {pending.kind === "pending" && <p className={styles.cartNote}>До получения квитанции отправка не считается подтверждённой. Временная копия запроса и контактов хранится в sessionStorage этой вкладки; после квитанции она удаляется.</p>}
                {pending.kind === "pending" && retryNeedsReview && <label className={styles.checkoutConsent}>
                  <input type="checkbox" checked={expiredRetryConfirmed} onChange={(event) => setExpiredRetryConfirmed(event.target.checked)} />
                  <span>Понимаю: прежняя отправка могла быть принята; повторяю только тот же запрос и ключ.</span>
                </label>}
                {feed.mode === "synthetic" && <p className={styles.syntheticBanner}>Только локальный тест: этот экран не создаёт CRM-сделку.</p>}
                <form className={styles.checkoutForm} onSubmit={handleSubmit}>
                  <label>Имя<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={120} autoComplete="name" required disabled={pendingLocked} /></label>
                  <label>Телефон<input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={40} autoComplete="tel" inputMode="tel" disabled={pendingLocked} /></label>
                  <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} autoComplete="email" disabled={pendingLocked} /></label>
                  <label>Комментарий<textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={800} rows={3} disabled={pendingLocked} /></label>
                  <label className={styles.checkoutConsent}>
                    <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required disabled={pendingLocked} />
                    <span>Согласен на обработку персональных данных для ответа на заявку.</span>
                  </label>
                  <p className={styles.checkoutLinks}><Link href="/consent">Текст согласия</Link><Link href="/privacy">Политика обработки данных</Link></p>
                  <div className={styles.checkoutButtons}>
                    <button type="submit" disabled={sending || !pendingReady || pending.kind === "legacy" || pending.kind === "invalid" || (retryNeedsReview && !expiredRetryConfirmed) || cart.length === 0 || (pending.kind !== "pending" && (!phone.trim() && !email.trim())) || (pending.kind !== "pending" && !consent)}>{sending ? "Отправка…" : pending.kind === "pending" ? "Повторить ту же отправку" : "Отправить заявку"}</button>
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
