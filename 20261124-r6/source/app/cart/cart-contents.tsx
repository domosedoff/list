"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { readCart, saveCart, type CartLine } from "../catalog/cart-storage";
import styles from "../catalog/catalog.module.css";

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
            {cart.map((line) => (
              <li key={line.id}>
                <div>
                  <strong>{line.title}</strong>
                  <span>{[line.dimensions, line.length, line.grade && `Сорт ${line.grade}`, line.sku].filter(Boolean).join(" · ")}</span>
                  <span>К заказу: {formatQuantity(line.roundedQuantity)} {line.unit}</span>
                  {line.finishes.length > 0 && <span>Отделка: {line.finishes.join(", ")}{line.color ? ` · цвет: ${line.color}` : ""}</span>}
                </div>
                <button type="button" aria-label={`Удалить ${line.title} из корзины`} onClick={() => setCart((current) => current.filter((item) => item.id !== line.id))}>Удалить</button>
              </li>
            ))}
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
