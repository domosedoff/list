"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { cartSnapshotForClient, cartSnapshotForServer, subscribeCart, saveCart, type CartLine } from "../catalog/cart-storage";
import { useSiteCatalog, type SiteCatalogProduct } from "../site-catalog";
import { buildStockValidationRequest, findPublishedVariant, requestStockValidation, type SiteVariant } from "../../lib/site-checkout";
import { formatSnapshotAsOf } from "../../lib/site-freshness";
import { cartQuantityAtMinimum, cartQuantityStep, changeCartQuantity } from "./cart-quantity";
import CheckoutForm from "./checkout-form";
import { AddressDelivery, rubles, type DeliveryChoice } from "./address-delivery";
import { calculateLinePricing, formatSiteMoney } from "../../lib/site-line-pricing";
import { parseRetailDiscountRules, priceCart, type DiscountRule } from "../../lib/site-cart-pricing";
import { businessPhone } from "../../lib/business-phone";
import pricingStyles from "./cart-pricing.module.css";
import styles from "../catalog/catalog.module.css";

function formatQuantity(value: number): string {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 }).format(value);
}

export default function CartContents({ checkoutVersion, validationEnabled, deliveryEnabled }: {
  checkoutVersion: string | null; validationEnabled: boolean; deliveryEnabled: boolean;
}) {
  const feed = useSiteCatalog();
  const productsBySku = useMemo(
    () => new Map<string, SiteVariant & SiteCatalogProduct>(feed.products.map((product) => [product.sku, product])),
    [feed.products],
  );
  const cart = useSyncExternalStore(subscribeCart, cartSnapshotForClient, cartSnapshotForServer);
  const [rules, setRules] = useState<DiscountRule[] | null>(null);
  const [delivery, setDelivery] = useState<DeliveryChoice | null>(null);
  const [receipt, setReceipt] = useState("");
  const [checking, setChecking] = useState(false);
  const [pendingIntake, setPendingIntake] = useState(false);
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);



  const snapshotTime = formatSnapshotAsOf(feed.catalog?.as_of);
  useEffect(() => {
    if (feed.mode !== "live" || feed.status !== "fresh") return;
    const controller = new AbortController();
    void fetch("/api/site/retail-discounts", { cache:"no-store", signal:controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(value => { if (!controller.signal.aborted) setRules(parseRetailDiscountRules(value)); })
      .catch(() => { if (!controller.signal.aborted) setRules(null); });
    return () => controller.abort();
  }, [feed.mode, feed.status, feed.catalog?.as_of]);

  const priced = cart.map(line => {
    const product = productsBySku.get(line.sku);
    const item = feed.status==="fresh" && product ? findPublishedVariant(feed.items,product) : null;
    const pricing = item && product ? calculateLinePricing(item,product,line.unit,line.quantity) : null;
    return pricing && item ? {...pricing,basisUnit:item.price.basis_unit} : null;
  });
  const normalizedCart = cart.map((line,index) => ({ ...line, quantity:priced[index]?.basisQuantity ?? 0,
    unit:priced[index]?.basisUnit ?? "" }));
  const validation = buildStockValidationRequest(normalizedCart, productsBySku, feed.items);
  const duplicate = new Set(cart.map(line=>line.sku)).size !== cart.length;
  // The server re-resolves every SKU. Unverified lines stay in the same request without a guessed conversion.
  const orderLines = cart.length > 0 && cart.length <= 20 && !duplicate && cart.every(line =>
    line.finishes.join(", ").length <= 80 && line.color.length <= 80 && line.grade.length <= 80)
    ? cart.map((line,index)=>({
      sku:line.sku,quantity:String(line.quantity),unit:priced[index]?.basisUnit ?? line.unit,
      requested_options:{finish:line.finishes.join(", "),color:line.color,grade:line.grade}
    })) : null;
  const summary = priceCart(priced.map(line=>line?.lineKopecks ?? null), feed.mode === "live" ? rules : null);
  const goodsTotal = summary ? summary.total / 100 : null;
  const deliveryTotal = delivery?.fulfillment === "delivery" ? delivery.rubles : null;
  const ruleText = rules?.length ? rules.map(({minimum,rate})=>
    `от ${rubles(minimum / 100)} — ${formatQuantity(rate / 100)}%`).join(" · ") : "";

  async function validateCart() {
    setMessage("");
    setMessageError(false);
    if (cart.length === 0) return;
    if (validation.blocked) {
      setMessage(validation.error === "line_limit_exceeded"
        ? "За одну проверку можно передать не более 100 позиций. Корзина оставлена без изменений в памяти вкладки; уменьшите её и повторите."
        : "Не удалось безопасно подготовить проверку. Корзина оставлена без изменений в этой вкладке.");
      setMessageError(true);
      return;
    }

    setChecking(true);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10_000);
    try {
      const result = await requestStockValidation(validation.lines, fetch, controller.signal);
      if (result === "success") {
        setMessage("Проверка завершена. Чтобы подтвердить заказ, свяжитесь с менеджером. Заявка, заказ и резерв не создавались.");
        setMessageError(false);
      } else if (result === "line_limit_exceeded") {
        setMessage("За одну проверку можно передать не более 100 позиций. Корзина оставлена без изменений в памяти вкладки; уменьшите её и повторите.");
        setMessageError(true);
      } else {
        setMessage("Проверка временно недоступна. Корзина оставлена без изменений; заявка, заказ и резерв не создавались.");
        setMessageError(true);
      }
    } catch {
      setMessage("Проверка временно недоступна. Корзина оставлена без изменений; заявка, заказ и резерв не создавались.");
      setMessageError(true);
    } finally {
      window.clearTimeout(timeout);
      setChecking(false);
    }
  }

  return (
    <div className={styles.cartContents}>
      <div className={styles.cartTopline}>
        <h1>Корзина</h1>
        {cart.length > 0 && <button type="button" disabled={checking || pendingIntake} onClick={() => { saveCart([]); setMessage(""); }}>Очистить</button>}
      </div>

      {feed.status === "stale" && <p className={styles.feedBanner} role="status">Данные о розничных ценах устарели; цены временно не отображаются.</p>}
      {feed.status === "error" && <p className={styles.feedBanner} role="status">Розничные цены временно недоступны.</p>}
      {feed.mode === "synthetic" && <p className={styles.syntheticBanner} role="status">Локальный тест: синтетические цены. Проверка не создаёт заявку, заказ или резерв.</p>}

      <section className={styles.cart} aria-label="Состав корзины">
        {cart.length > 0 && <p className={styles.cartNote}>Корзина хранится в этой вкладке. Цены обновляются из платформы при открытии сайта.</p>}
        {receipt && <p className={styles.addStatus} role="status">Заявка передана менеджеру. Номер: {receipt}. Менеджер подтвердит наличие и условия.</p>}
        {cart.length ? (
          <>
            <ul className={styles.cartList}>
              {cart.map((line,index) => {
                const product = productsBySku.get(line.sku);
                const item = feed.status === "fresh" && product ? findPublishedVariant(feed.items, product) : null;
                const title = line.title.trim() || product?.sku || line.sku;
                const step = cartQuantityStep(line, product);
                const decreaseDisabled = cartQuantityAtMinimum(line, product);
                const amount = priced[index];
                return (
                  <li key={line.id}>
                    <div>
                      <strong>{title}</strong>
                      <span>{[line.dimensions, line.length, line.grade && `Сорт ${line.grade}`, line.sku].filter(Boolean).join(" · ")}</span>
                      {line.finishes.length > 0 && <span>Отделка под заказ: {line.finishes.join(", ")}{line.color ? " · " + line.color : ""}. Стоимость не включена.</span>}
                      <span>Запрос: {formatQuantity(line.quantity)} {line.unit}</span>
                      {item && amount
                        ? <span className={pricingStyles.amount}>{formatSiteMoney(amount.unitKopecks)} / {amount.unit} · <strong>{formatSiteMoney(amount.lineKopecks)}</strong> за позицию</span>
                        : <span>Цена для выбранного варианта временно недоступна.</span>}
                      {product?.kind === "timber" && <span>Количество целых досок — ориентир. Наличие подтвердит менеджер.</span>}
                    </div>
                    <div className={styles.cartQuantityControls} role="group" aria-label={`Количество: ${title}`}>
                      <button className={styles.cartQuantityButton} type="button" aria-label={`Уменьшить количество: ${title}`} disabled={checking || pendingIntake || decreaseDisabled} onClick={() => saveCart((current) => current.map((item) => item.id === line.id ? changeCartQuantity(item, -1, product) : item))}>−</button>
                      <output className={styles.cartQuantityValue} aria-label={product?.kind === "timber" ? "Ориентир по целым доскам" : "Количество"}>
                        {product?.kind === "timber" ? "≈ " : ""}{formatQuantity(product?.kind === "timber" ? line.roundedQuantity : line.quantity)} {line.unit}
                      </output>
                      <button className={styles.cartQuantityButton} type="button" aria-label={`Увеличить количество: ${title}`} disabled={checking || pendingIntake || step === null} onClick={() => saveCart((current) => current.map((item) => item.id === line.id ? changeCartQuantity(item, 1, product) : item))}>+</button>
                      <button className={styles.cartRemoveButton} type="button" aria-label={`Удалить ${title} из корзины`} disabled={checking || pendingIntake} onClick={() => saveCart((current) => current.filter((item) => item.id !== line.id))}>×</button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <section className={pricingStyles.summary} aria-label="Стоимость корзины" aria-live="polite">
              {summary && <dl><div><dt>Материалы</dt><dd>{summary.discount>0 && <del>{formatSiteMoney(summary.subtotal)}</del>}<strong>{formatSiteMoney(summary.total)}</strong></dd></div>
                {summary.discount>0 && <div><dt>Скидка {formatQuantity(summary.rate / 100)}%</dt><dd>−{formatSiteMoney(summary.discount)}</dd></div>}
                {!checkoutVersion && deliveryTotal!==null && <><div><dt>Доставка</dt><dd>{rubles(deliveryTotal)}</dd></div>
                  <div><dt>Предварительно итого</dt><dd><strong>{rubles(summary.total/100+deliveryTotal)}</strong></dd></div></>}
              </dl>}
              {ruleText && <small>Розничная скидка на материалы: {ruleText}. Доставка в скидку не входит.</small>}
              {feed.mode==="live" && rules===null && <small>Скидка уточняется. Показана цена материалов до скидки.</small>}
            </section>

            {checkoutVersion ? <CheckoutForm version={checkoutVersion} deliveryEnabled={deliveryEnabled}
              lines={orderLines} goodsTotal={goodsTotal} onBusy={setChecking} onPendingChange={setPendingIntake} onPlaced={code=>{saveCart([]);setReceipt(code);}}/> : <>
              <AddressDelivery ready={deliveryEnabled} warehouse onEstimate={setDelivery} disabled={checking} />
              <p className={styles.cartNote}>Оформление через менеджера: <a href={businessPhone.href}>{businessPhone.label}</a>. Онлайн-оплаты и автоматического резерва пока нет.</p>
              {message && <p className={messageError ? styles.feedBanner : styles.addStatus} role={messageError ? "alert" : "status"}>{message}</p>}
              {validationEnabled ? <button className={styles.checkoutOpenButton} type="button" disabled={checking || validation.blocked} onClick={() => void validateCart()}>
                {checking ? "Проверяем…" : "Проверить корзину"}
              </button> : <p className={styles.cartNote} role="status">Проверка количества сейчас недоступна. Передайте состав корзины менеджеру по телефону выше.</p>}
            </>}
            {checkoutVersion && cart.length > 20 && <p className={styles.feedBanner} role="alert">В одной заявке может быть не более 20 позиций. Корзина сохранена, заявка не отправлена.</p>}
            {checkoutVersion && duplicate && <p role="alert">Объедините одинаковые артикулы перед отправкой.</p>}
            {!checkoutVersion && cart.length > 100 && <p className={styles.feedBanner} role="alert">За одну проверку можно передать не более 100 позиций.</p>}
            {feed.status === "fresh" && validation.blocked && validation.error !== "line_limit_exceeded" && <p className={styles.feedBanner} role="alert">Не удалось подтвердить точные позиции. Проверьте варианты в каталоге.</p>}
          </>
        ) : (
          receipt ? null : <p className={styles.emptyCart}>Пока пусто. Выберите материал в каталоге.</p>
        )}
      </section>

      {snapshotTime && feed.status === "fresh" && <p className={styles.cartNote}>Цены платформы на <time dateTime={feed.catalog?.as_of ?? ""}>{snapshotTime} МСК</time>.</p>}
      <Link className={styles.cartBackLink} href="/catalog">← Вернуться в каталог</Link>
    </div>
  );
}
