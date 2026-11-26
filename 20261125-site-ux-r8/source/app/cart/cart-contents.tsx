"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import catalogData from "../catalog/catalog-products.json";
import { readCart, saveCart, type CartLine } from "../catalog/cart-storage";
import { cartQuantityAtMinimum, cartQuantityStep, changeCartQuantity } from "./cart-quantity";
import styles from "../catalog/catalog.module.css";

const productsBySku = new Map(catalogData.products.map((product) => [product.sku, product]));

function formatQuantity(value: number) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 }).format(value);
}

export default function CartContents() {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartReady, setCartReady] = useState(false);

  useEffect(() => {
    setCart(readCart());
    setCartReady(true);
  }, []);

  useEffect(() => {
    if (cartReady) saveCart(cart);
  }, [cart, cartReady]);

  return (
    <div className={styles.cartPage}>
      <div className={styles.cartHeading}>
        <h1 className={styles.cartPageTitle}>Корзина</h1>
        <span>Позиций: {cart.length}</span>
        {cart.length > 0 && <button type="button" onClick={() => setCart([])}>Очистить</button>}
      </div>

      <section className={styles.cart} aria-label="Состав корзины">
        {cart.length ? (
          <ul className={styles.cartList}>
            {cart.map((line) => {
              const product = productsBySku.get(line.sku);
              const title = line.title.trim() || product?.title || line.sku;
              const step = cartQuantityStep(line, product);
              const decreaseDisabled = cartQuantityAtMinimum(line, product);
              return (
                <li key={line.id}>
                  <div>
                    <strong>{title}</strong>
                    <span>{[line.dimensions, line.length, line.grade && `Сорт ${line.grade}`, line.sku].filter(Boolean).join(" · ")}</span>
                    {line.finishes.length > 0 && <span>Отделка: {line.finishes.join(", ")}{line.color ? ` · цвет: ${line.color}` : ""}</span>}
                  </div>
                  <div className={styles.cartQuantityControls} role="group" aria-label={`Количество: ${title}`}>
                    <button className={styles.cartQuantityButton} type="button" aria-label={`Уменьшить количество: ${title}`} disabled={decreaseDisabled} onClick={() => setCart((current) => current.map((item) => item.id === line.id ? changeCartQuantity(item, -1, product) : item))}>−</button>
                    <output className={styles.cartQuantityValue} aria-label="К заказу">{formatQuantity(line.roundedQuantity)} {line.unit}</output>
                    <button className={styles.cartQuantityButton} type="button" aria-label={`Увеличить количество: ${title}`} disabled={step === null} onClick={() => setCart((current) => current.map((item) => item.id === line.id ? changeCartQuantity(item, 1, product) : item))}>+</button>
                    <button className={styles.cartRemoveButton} type="button" aria-label={`Удалить ${title} из корзины`} onClick={() => setCart((current) => current.filter((item) => item.id !== line.id))}>×</button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={styles.emptyCart}>Пока пусто. Выберите материал в каталоге.</p>
        )}
        <p className={styles.cartNote}>Корзина хранится в этой вкладке. Заявка не отправляется, остаток не резервируется; цену и наличие подтвердит менеджер.</p>
      </section>

      <Link className={styles.cartBackLink} href="/catalog">← Вернуться в каталог</Link>
    </div>
  );
}
