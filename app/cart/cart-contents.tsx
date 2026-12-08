"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { readCart, saveCart, type CartLine } from "../catalog/cart-storage";
import { useSiteCatalog, type SiteCatalogProduct } from "../site-catalog";
import { buildStockValidationRequest, findPublishedVariant, formatRetailPrice, requestStockValidation, type SiteVariant } from "../../lib/site-checkout";
import { formatSnapshotAsOf } from "../../lib/site-freshness";
import { cartQuantityAtMinimum, cartQuantityStep, changeCartQuantity } from "./cart-quantity";
import CheckoutForm from "./checkout-form";
import { rubles } from "./address-delivery";
import styles from "../catalog/catalog.module.css";

function formatQuantity(value: number): string {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 }).format(value);
}

export default function CartContents({ checkoutVersion, deliveryEnabled }: { checkoutVersion: string | null; deliveryEnabled: boolean }) {
  const feed = useSiteCatalog();
  const productsBySku = useMemo(
    () => new Map<string, SiteVariant & SiteCatalogProduct>(feed.products.map((product) => [product.sku, product])),
    [feed.products],
  );
  const [cart, setCart] = useState<CartLine[]>([]);
  const [receipt, setReceipt] = useState("");
  const [cartReady, setCartReady] = useState(false);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);

  useEffect(() => {
    setCart(readCart());
    setCartReady(true);
  }, []);

  useEffect(() => {
    if (cartReady) saveCart(cart);
  }, [cart, cartReady]);

  const snapshotTime = formatSnapshotAsOf(feed.catalog?.as_of);
  const validation = useMemo(
    () => buildStockValidationRequest(cart, productsBySku, feed.items),
    [cart, feed.items, productsBySku],
  );

  const duplicate = new Set(cart.map(line=>line.sku)).size !== cart.length;
  const orderLines = !validation.blocked && feed.status === "fresh" && feed.mode === "live" && !duplicate
    ? validation.lines.map(({sku,quantity,unit},index)=>({
      sku,quantity,unit,requested_options:{finish:cart[index].finishes.join(", ").slice(0,80),color:cart[index].color.slice(0,80),grade:cart[index].grade.slice(0,80)}
    })) : null;
  const amounts = cart.map(line=>{
    const product=productsBySku.get(line.sku);
    const item=feed.status==="fresh"&&product?findPublishedVariant(feed.items,product):null;
    return item && item.price.basis_unit===line.unit ? item.price.amount_kopecks*line.roundedQuantity/100 : null;
  });
  const goodsTotal = amounts.length && amounts.every(x=>x!==null) ? amounts.reduce<number>((sum,x)=>sum+(x??0),0) : null;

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
        {cart.length > 0 && <button type="button" disabled={checking} onClick={() => { setCart([]); setMessage(""); }}>Очистить</button>}
      </div>

      {feed.status === "stale" && <p className={styles.feedBanner} role="status">Данные о розничных ценах устарели; цены временно не отображаются.</p>}
      {feed.status === "error" && <p className={styles.feedBanner} role="status">Розничные цены временно недоступны.</p>}
      {feed.mode === "synthetic" && <p className={styles.syntheticBanner} role="status">Локальный тест: синтетические цены. Проверка не создаёт заявку, заказ или резерв.</p>}

      <section className={styles.cart} aria-label="Состав корзины">
        {cart.length > 0 && <p className={styles.cartNote}>Корзина хранится только в памяти этой вкладки и очистится при перезагрузке или закрытии.</p>}
        {receipt && <p className={styles.addStatus} role="status">Заказ передан менеджеру. Номер заявки: {receipt}. Менеджер подтвердит наличие и условия.</p>}
        {cart.length ? (
          <>
            <ul className={styles.cartList}>
              {cart.map((line) => {
                const product = productsBySku.get(line.sku);
                const item = feed.status === "fresh" && product ? findPublishedVariant(feed.items, product) : null;
                const title = line.title.trim() || product?.sku || line.sku;
                const step = cartQuantityStep(line, product);
                const decreaseDisabled = cartQuantityAtMinimum(line, product);
                const updatedAt = formatSnapshotAsOf(item?.price.updated_at);
                return (
                  <li key={line.id}>
                    <div>
                      <strong>{title}</strong>
                      <span>{[line.dimensions, line.length, line.grade && `Сорт ${line.grade}`, line.sku].filter(Boolean).join(" · ")}</span>
                      {line.finishes.length > 0 && <span>Отделка под заказ: {line.finishes.join(", ")}{line.color ? " · " + line.color : ""}. Стоимость не включена.</span>}
                      <span>Запрос: {formatQuantity(line.quantity)} {line.unit}</span>
                      {item
                        ? <span>Розничная цена: {formatRetailPrice(item)}{updatedAt ? <> · обновлена <time dateTime={item.price.updated_at}>{updatedAt} МСК</time></> : null}</span>
                        : <span>Розничная цена для этого точного варианта не опубликована.</span>}
                      {line.unit === "м²" && product?.kind === "timber" && <span>≈ — ориентир по целым доскам; отгрузку подтвердит менеджер.</span>}
                    </div>
                    <div className={styles.cartQuantityControls} role="group" aria-label={`Количество: ${title}`}>
                      <button className={styles.cartQuantityButton} type="button" aria-label={`Уменьшить количество: ${title}`} disabled={checking || decreaseDisabled} onClick={() => setCart((current) => current.map((item) => item.id === line.id ? changeCartQuantity(item, -1, product) : item))}>−</button>
                      <output className={styles.cartQuantityValue} aria-label="Ориентир по целым доскам">≈ {formatQuantity(line.roundedQuantity)} {line.unit}</output>
                      <button className={styles.cartQuantityButton} type="button" aria-label={`Увеличить количество: ${title}`} disabled={checking || step === null} onClick={() => setCart((current) => current.map((item) => item.id === line.id ? changeCartQuantity(item, 1, product) : item))}>+</button>
                      <button className={styles.cartRemoveButton} type="button" aria-label={`Удалить ${title} из корзины`} disabled={checking} onClick={() => setCart((current) => current.filter((item) => item.id !== line.id))}>×</button>
                    </div>
                  </li>
                );
              })}
            </ul>
            {goodsTotal !== null && <p><strong>Материалы: {rubles(goodsTotal)}</strong> · предварительно, без доставки</p>}
            {duplicate && checkoutVersion && <p role="alert">Оставьте одну строку на артикул. Разные варианты отделки укажите в комментарии.</p>}
            {checkoutVersion ? <CheckoutForm version={checkoutVersion} deliveryEnabled={deliveryEnabled}
              lines={orderLines} goodsTotal={goodsTotal} onBusy={setChecking} onPlaced={code=>{setCart([]);setReceipt(code);}}/> : <>
              <p className={styles.cartNote}>Онлайн-оформление пока не подключено. Проверка не создаёт заявку и не резервирует товар.</p>
              {message && <p className={messageError ? styles.feedBanner : styles.addStatus} role={messageError ? "alert" : "status"}>{message}</p>}
              <button className={styles.checkoutOpenButton} type="button" disabled={checking || !cartReady || validation.blocked} onClick={() => void validateCart()}>
                {checking ? "Проверяем…" : "Проверить корзину"}
              </button>
            </>}
            {cart.length > 100 && <p className={styles.feedBanner} role="alert">За один раз можно передать не более 100 позиций.</p>}
            {validation.blocked && validation.error !== "line_limit_exceeded" && <p className={styles.feedBanner} role="alert">Не удалось подтвердить точные позиции. Проверьте варианты в каталоге.</p>}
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
