"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import catalogData from "../catalog/catalog-products.json";
import { readCart, saveCart, type CartLine } from "../catalog/cart-storage";
import styles from "../catalog/catalog.module.css";

const productsBySku = new Map(catalogData.products.map((product) => [product.sku, product]));

function formatQuantity(value: number) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 }).format(value);
}

function roundQuantity(value: number) {
  return Number(value.toFixed(3));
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

  function changeQuantity(line: CartLine, direction: -1 | 1) {
    setCart((current) => current.map((item) => {
      if (item.id !== line.id) return item;
      const lengthM = productsBySku.get(item.sku)?.lengthM;
      if (item.unit === "пог. м" && lengthM && lengthM > 0) {
        const boards = Math.max(1, (item.boards ?? Math.ceil(item.roundedQuantity / lengthM - 1e-9)) + direction);
        const quantity = roundQuantity(boards * lengthM);
        return { ...item, boards, quantity, roundedQuantity: quantity };
      }
      const quantity = Math.max(1, roundQuantity(item.roundedQuantity + direction));
      return { ...item, quantity, roundedQuantity: quantity };
    }));
  }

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
              const title = line.title.trim() || productsBySku.get(line.sku)?.title || line.sku;
              const lengthM = line.unit === "пог. м" ? productsBySku.get(line.sku)?.lengthM : null;
              const minimum = lengthM && lengthM > 0 ? lengthM : 1;
              return (
                <li key={line.id}>
                  <div>
                    <strong>{title}</strong>
                    <span>{[line.dimensions, line.length, line.grade && `Сорт ${line.grade}`, line.sku].filter(Boolean).join(" · ")}</span>
                    {line.finishes.length > 0 && <span>Отделка: {line.finishes.join(", ")}{line.color ? ` · цвет: ${line.color}` : ""}</span>}
                  </div>
                  <div className={styles.cartQuantityControls} role="group" aria-label={`Количество: ${title}`}>
                    <button className={styles.cartQuantityButton} type="button" aria-label={`Уменьшить количество: ${title}`} disabled={line.roundedQuantity <= minimum + 1e-9} onClick={() => changeQuantity(line, -1)}>−</button>
                    <output className={styles.cartQuantityValue} aria-label="К заказу">{formatQuantity(line.roundedQuantity)} {line.unit}</output>
                    <button className={styles.cartQuantityButton} type="button" aria-label={`Увеличить количество: ${title}`} onClick={() => changeQuantity(line, 1)}>+</button>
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
