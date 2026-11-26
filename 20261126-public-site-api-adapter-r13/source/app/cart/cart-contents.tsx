"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import catalogData from "../catalog/catalog-products.json";
import { isCartLine, readCart, saveCart, type CartLine } from "../catalog/cart-storage";
import { useSiteCatalog } from "../site-catalog";
import { buildSiteIntakeDraft, canonicalUnitForDisplay, displayErpUnit, matchesPublishedVariant } from "../../lib/site-checkout";
import { clearPendingIntake, pendingRetryNeedsReview, readPendingIntake, savePendingIntake, type PendingIntakeRecord, type PendingIntakeState } from "./pending-intake-storage";
import { cartQuantityAtMinimum, cartQuantityStep, changeCartQuantity } from "./cart-quantity";
import styles from "../catalog/catalog.module.css";

const productsBySku = new Map(catalogData.products.map((product) => [product.sku, product]));

function formatQuantity(value: number) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 }).format(value);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isValidReceipt(value: unknown, recovered = false): value is Record<string, unknown> {
  return isPlainRecord(value) && value.order_intake_created === true
    && typeof value.receipt_id === "string" && value.receipt_id.length > 0
    && typeof value.replayed === "boolean" && value.order_created === false && value.reservation_created === false
    && (!recovered || (value.receipt_recovered === true && value.replayed === true))
    && ((value.status === "request_received" && value.shortage === false && value.verification_required === false)
      || (value.status === "shortage_request_received" && value.shortage === true && value.verification_required === false)
      || (value.status === "verification_request_received" && value.shortage === null && value.verification_required === true));
}

function createIdempotencyKey(): string {
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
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
  const [recoveryState, setRecoveryState] = useState<"idle" | "checking" | "not_found" | "error">("idle");
  const [retryAfterNotFoundConfirmed, setRetryAfterNotFoundConfirmed] = useState(false);
  const [expiredRetryConfirmed, setExpiredRetryConfirmed] = useState(false);
  const [retryLocked, setRetryLocked] = useState(false);
  const retryBody = useRef<string | null>(null);
  const [receipt, setReceipt] = useState<{ mode: "live" | "synthetic"; id: string; replayed: boolean; shortage: boolean | null; verification: boolean } | null>(null);
  const pendingLocked = sending || retryLocked;
  const retryNeedsReview = pending.kind === "pending" && pendingRetryNeedsReview(pending.record);

  useEffect(() => {
    const savedPending = readPendingIntake(window.sessionStorage);
    setPending(savedPending);
    setCart(readCart());
    setCartReady(true);
    setPendingReady(true);

    if (savedPending.kind === "pending") {
      setRecoveryState("checking");
      setStatus("Проверяем, есть ли квитанция у прежней отправки…");
      fetch("/api/site/intake/receipt", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "idempotency-key": savedPending.record.key },
      }).then(async (response) => {
        const value: unknown = await response.json();
        if (response.status === 404 && isPlainRecord(value) && value.error === "intake_receipt_not_found") {
          setRecoveryState("not_found");
          setStatus("Платформа пока не нашла квитанцию. Контактные данные не сохранялись; введите их снова, чтобы вручную повторить запрос с тем же ключом.");
          setStatusError(true);
          return;
        }
        if (!response.ok || !isPlainRecord(value) || (value.mode !== "live" && value.mode !== "synthetic")
          || !isValidReceipt(value.receipt, true)) throw new Error("receipt_lookup_unavailable");
        const saved = value.receipt;
        setReceipt({ mode: value.mode, id: saved.receipt_id as string, replayed: true,
          shortage: saved.shortage as boolean | null, verification: saved.verification_required as boolean });
        setStatus(value.mode === "synthetic"
          ? "Найдена локальная синтетическая квитанция; CRM-сделка не создавалась."
          : "Квитанция прежней отправки найдена. Заявка уже записана на платформе и связана с CRM; повторно ничего не отправляли.");
        setStatusError(false);
        setModalOpen(true);
        if (value.mode === "live") setCart([]);
        clearPendingIntake(window.sessionStorage);
        setPending({ kind: "none" });
        setRetryLocked(false);
        retryBody.current = null;
        setRecoveryState("idle");
      }).catch(() => {
        setRecoveryState("error");
        setStatus("Не удалось проверить статус прежней отправки. Данные и ключ не передавались повторно; проверьте статус позже.");
        setStatusError(true);
      });
    } else if (savedPending.kind === "invalid") {
      setStatus("Старое состояние отправки повреждено. Оно могло быть принято; повторная отправка заблокирована до проверки менеджером.");
      setStatusError(true);
    }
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

  function acceptReceipt(mode: "live" | "synthetic", saved: Record<string, unknown>, recovered = false) {
    if (!isValidReceipt(saved, recovered)) return false;
    const result = {
      mode,
      id: saved.receipt_id as string,
      replayed: saved.replayed as boolean,
      shortage: saved.shortage as boolean | null,
      verification: saved.verification_required as boolean,
    };
    setReceipt(result);
    setStatus(mode === "synthetic"
      ? "Локальная проверка пройдена. Синтетическая квитанция; CRM-сделка не создавалась."
      : recovered
        ? "Квитанция прежней отправки найдена. Заявка записана на платформе и связана с CRM; повторно ничего не отправляли."
        : result.verification
          ? "Заявка сохранена на платформе и передана в CRM для проверки позиции и количества. Это не заказ и не резерв."
          : result.shortage
            ? "Заявка сохранена на платформе и передана в CRM; менеджер проверит возможность поставки. Это не заказ и не резерв."
            : "Заявка сохранена на платформе и передана в CRM. Это не подтверждение заказа и не резерв.");
    setStatusError(false);
    setModalOpen(true);
    if (mode === "live") setCart([]);
    try {
      clearPendingIntake(window.sessionStorage);
      setPending({ kind: "none" });
      setRetryLocked(false);
      setRetryAfterNotFoundConfirmed(false);
      setExpiredRetryConfirmed(false);
      retryBody.current = null;
      setRecoveryState("idle");
    } catch {
      setStatus("Квитанция получена: заявка записана. Не удалось удалить ключ восстановления из браузера; повторная отправка остаётся заблокированной.");
      setRetryLocked(true);
    }
    return true;
  }

  async function lookupReceipt(key: string): Promise<"found" | "not_found" | "error"> {
    setRecoveryState("checking");
    try {
      const response = await fetch("/api/site/intake/receipt", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "idempotency-key": key },
      });
      const value: unknown = await response.json();
      if (response.status === 404 && isPlainRecord(value) && value.error === "intake_receipt_not_found") {
        setRecoveryState("not_found");
        return "not_found";
      }
      if (!response.ok || !isPlainRecord(value) || (value.mode !== "live" && value.mode !== "synthetic")
        || !isValidReceipt(value.receipt, true) || !acceptReceipt(value.mode, value.receipt, true)) {
        throw new Error("invalid_receipt_recovery");
      }
      return "found";
    } catch {
      setRecoveryState("error");
      return "error";
    }
  }

  function abandonPendingIntake() {
    if (pending.kind === "none") return;
    const warning = pending.kind === "pending"
      ? "Предыдущая отправка могла быть принята. Очистка ключа лишит сайт возможности проверить квитанцию; она не отменит заявку. Продолжить?"
      : "Старое состояние отправки могло быть принято. Очистка не отменит заявку и лишит сайт возможности проверить квитанцию. Продолжить?";
    if (!window.confirm(warning)) return;
    try {
      clearPendingIntake(window.sessionStorage);
      setPending({ kind: "none" });
      setRetryLocked(false);
      setRecoveryState("idle");
      retryBody.current = null;
      setExpiredRetryConfirmed(false);
      setRetryAfterNotFoundConfirmed(false);
      setDisplayName("");
      setPhone("");
      setEmail("");
      setNote("");
      setConsent(false);
      setStatus("Ключ восстановления очищен. Это не отменило возможную ранее принятую заявку.");
      setStatusError(false);
    } catch {
      setStatus("Не удалось очистить ключ восстановления. Новая отправка заблокирована.");
      setStatusError(true);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || !pendingReady) return;
    if (pending.kind === "invalid") {
      setStatus("Не удалось безопасно прочитать ключ прежней отправки. Она могла быть принята; не создавайте новую заявку до проверки менеджером.");
      setStatusError(true);
      return;
    }
    const retrying = pending.kind === "pending";
    if (retrying && pending.record.legacy) {
      setStatus("Найден ключ от прежней версии. Проверка квитанции доступна, но повтор отправки заблокирован: исходные данные больше не хранятся.");
      setStatusError(true);
      return;
    }
    if (retrying && recoveryState !== "not_found") {
      setStatus("Сначала проверьте квитанцию прежней отправки. Новый запрос пока не отправлен.");
      setStatusError(true);
      return;
    }
    if (retrying && !retryAfterNotFoundConfirmed) {
      setStatus("Подтвердите, что платформа не нашла квитанцию и вы хотите вручную повторить запрос с тем же ключом.");
      setStatusError(true);
      return;
    }
    if (retrying && retryNeedsReview && !expiredRetryConfirmed) {
      setStatus("Прошло больше суток. Подтвердите продолжение с тем же ключом или свяжитесь с менеджером.");
      setStatusError(true);
      return;
    }
    if (!retryBody.current && !feed.consentVersion) {
      setStatus("Форма ещё не подключена к утверждённому профилю сайта. Заявка не отправлена.");
      setStatusError(true);
      return;
    }

    let pendingRecord: PendingIntakeRecord;
    let body = retryBody.current ?? "";
    try {
      if (retrying) pendingRecord = pending.record;
      if (!body) {
        if (!phone.trim() && !email.trim()) {
          setStatus("Укажите телефон или email для ответа менеджера.");
          setStatusError(true);
          return;
        }
        const draft = buildSiteIntakeDraft(cart, feed.status, feed.itemsBySku, productsBySku, {
          name: displayName,
          ...(phone ? { phone } : {}),
          ...(email ? { email } : {}),
        }, feed.consentVersion || "", note);
        if (!draft) {
          setStatus("Не удалось безопасно описать все позиции корзины. Запрос не отправлен; проверьте данные и обратитесь к менеджеру.");
          setStatusError(true);
          return;
        }
        body = JSON.stringify(draft);
      }
      if (!retrying) {
        pendingRecord = savePendingIntake(window.sessionStorage, createIdempotencyKey);
        setPending({ kind: "pending", record: pendingRecord });
      } else pendingRecord = pending.record;
      retryBody.current = body;
    } catch {
      setStatus("Не удалось сохранить только ключ восстановления в этой вкладке. Отправка не выполнена.");
      setStatusError(true);
      return;
    }

    setSending(true);
    setStatus(retrying ? "Сначала сверяем квитанцию, затем при необходимости повторим тот же запрос с тем же ключом…" : "Отправляем запрос…");
    setStatusError(false);
    let postAttempted = false;
    try {
      if (retrying) {
        const recovered = await lookupReceipt(pendingRecord.key);
        if (recovered === "found") return;
        if (recovered === "error") throw new Error("Не удалось проверить квитанцию. Повторная отправка остановлена.");
      }

      postAttempted = true;
      const response = await fetch("/api/site/intake", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "content-type": "application/json", "idempotency-key": pendingRecord.key },
        body,
      });
      const value: unknown = await response.json();
      if (!response.ok || !isPlainRecord(value) || (value.mode !== "live" && value.mode !== "synthetic")
        || !isValidReceipt(value.receipt)) {
        const code = isPlainRecord(value) && typeof value.error === "string" ? value.error : "intake_unavailable";
        throw new Error(code);
      }
      if (!acceptReceipt(value.mode, value.receipt)) throw new Error("invalid_receipt");
    } catch (error) {
      const code = error instanceof Error ? error.message : "intake_unavailable";
      const recovered = postAttempted ? await lookupReceipt(pendingRecord.key) : "error";
      if (recovered === "found") return;
      setRetryLocked(Boolean(retryBody.current));
      setRetryAfterNotFoundConfirmed(false);
      const suffix = recovered === "not_found"
        ? " Платформа не нашла квитанцию; ключ сохранён. Повтор возможен только вручную с тем же ключом."
        : " Статус неизвестен; ключ сохранён. Сначала проверьте квитанцию, повторная отправка пока заблокирована.";
      setStatus(code === "idempotency_payload_conflict"
        ? "Платформа сообщила о конфликте содержимого для этого ключа. Новый ключ не создан; обратитесь к менеджеру." + suffix
        : code === "integration_disabled" || code === "publication_not_found"
          ? "Интеграция ещё не подключена; заявка не подтверждена." + suffix
          : "Не удалось подтвердить отправку. Она могла быть принята; сайт не создал новую попытку автоматически." + suffix);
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
        <p>{pending.record.legacy
          ? "Сохранён только ключ прежней версии. Проверьте квитанцию; повторная отправка с этим ключом заблокирована."
          : recoveryState === "checking"
            ? "Проверяем квитанцию прежней отправки. Новая заявка не отправляется."
            : recoveryState === "not_found"
              ? "Квитанция пока не найдена. Если решите повторить заявку, используйте прежний ключ; после перезагрузки контакты нужно ввести снова."
              : recoveryState === "error"
                ? "Статус отправки неизвестен. Перед повтором сначала проверьте квитанцию."
                : "Есть незавершённая отправка. Статус нужно сверить по той же квитанции; новый ключ автоматически не создаётся."}</p>
        <p>В sessionStorage хранится только случайный ключ для проверки квитанции. Контакты и тело заявки в браузерное хранилище не записываются.</p>
        <div className={styles.checkoutButtons}>
          <button type="button" disabled={sending || recoveryState === "checking"} onClick={() => void lookupReceipt(pending.record.key)}>Проверить квитанцию</button>
          <button className={styles.secondaryButton} type="button" disabled={sending || recoveryState !== "not_found"} onClick={openCheckout}>{retryNeedsReview ? "Продолжить с тем же ключом" : "Повторить вручную"}</button>
          <button className={styles.secondaryButton} type="button" disabled={sending} onClick={abandonPendingIntake}>Очистить ключ…</button>
        </div>
      </div>}
      {pending.kind === "invalid" && <p className={styles.feedBanner} role="alert">
        Не удалось безопасно восстановить ключ прежней отправки. Она могла быть принята; не создавайте новую заявку до проверки менеджером.
        <button type="button" disabled={sending} onClick={abandonPendingIntake}>Очистить состояние…</button>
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
                      {product?.kind === "timber" && line.unit === "м²" && <span>Цена указана за м²; наличие и запрос сверяются по введённым м². ≈ — ориентир по целым доскам; отгрузку подтвердит менеджер.</span>}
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
            <button className={styles.checkoutOpenButton} type="button" disabled={pending.kind === "invalid"} onClick={openCheckout}>{pending.kind === "pending" ? "Проверить прежнюю отправку" : "Оставить заявку менеджеру"}</button>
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
                  ? pending.record.legacy
                    ? "Для старой отправки можно проверить только квитанцию. Повтор с прежним ключом заблокирован, потому что исходные данные больше не хранятся."
                    : recoveryState === "not_found"
                      ? "Перед повтором квитанция уже проверена. Введите контактные данные заново; запрос уйдёт только после вашего подтверждения с тем же ключом."
                      : "Сначала проверьте квитанцию. Пока статус неясен, новый POST не отправляется."
                  : pending.kind === "invalid"
                    ? "Не удалось безопасно восстановить прежнюю отправку. Она могла быть принята; обратитесь к менеджеру."
                    : assessment === "shortage"
                  ? "Запрошенный объём выше доступного по последнему снимку. После успешной отправки менеджер проверит возможность поставки."
                  : assessment === "manager_verification"
                    ? "Погонные метры не сравниваются с ERP-остатком в м². После успешной отправки и квитанции менеджер сможет проверить количество и доступность."
                    : assessment === "unresolved"
                      ? "Позиция будет передана как непроверенный запрос менеджеру; сайт не покажет цену или остаток для неподтверждённого соответствия."
                    : assessment === "stale" || assessment === "unavailable"
                      ? "Актуальность цены и остатка не подтверждена. Корзина может быть отправлена только как запрос на проверку; числа не показываются."
                      : "После успешной отправки менеджер свяжется с вами и подтвердит условия. Заявка не создаёт заказ или резерв."}</p>
                {pending.kind === "pending" && recoveryState === "not_found" && !pending.record.legacy && <label className={styles.checkoutConsent}>
                  <input type="checkbox" checked={retryAfterNotFoundConfirmed} onChange={(event) => setRetryAfterNotFoundConfirmed(event.target.checked)} />
                  <span>Квитанция не найдена. Понимаю, что после перезагрузки нужно заново ввести контактные данные; повтор использует прежний ключ.</span>
                </label>}
                {pending.kind === "pending" && <p className={styles.cartNote}>До получения квитанции отправка не считается подтверждённой. В sessionStorage хранится только ключ восстановления, не контакты и не текст заявки.</p>}
                {pending.kind === "pending" && retryNeedsReview && <label className={styles.checkoutConsent}>
                  <input type="checkbox" checked={expiredRetryConfirmed} onChange={(event) => setExpiredRetryConfirmed(event.target.checked)} />
                  <span>Прошло больше суток. Прежняя отправка могла быть принята; продолжаю только с тем же ключом.</span>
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
                    <button type="submit" disabled={sending || !pendingReady || pending.kind === "invalid"
                      || (pending.kind === "pending" && (pending.record.legacy || recoveryState !== "not_found" || !retryAfterNotFoundConfirmed))
                      || (retryNeedsReview && !expiredRetryConfirmed) || cart.length === 0
                      || (!retryBody.current && (!phone.trim() && !email.trim())) || (!retryBody.current && !consent)}>{sending ? "Отправка…" : pending.kind === "pending" ? "Проверить и повторить с тем же ключом" : "Отправить заявку"}</button>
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
