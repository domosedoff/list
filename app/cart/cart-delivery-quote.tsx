"use client";

import { useState, type FormEvent } from "react";
import styles from "../catalog/catalog.module.css";

const price = new Intl.NumberFormat("ru-RU", { style: "currency", currency: "RUB", minimumFractionDigits: 0 });
const distance = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
const unavailable = "Не удалось рассчитать доставку. Попробуйте позже или уточните стоимость у менеджера.";

export default function CartDeliveryQuote() {
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState(false);

  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !address.trim()) return;
    setLoading(true);
    setResult("");
    setError(false);
    try {
      const response = await fetch("/api/site/delivery/quote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: address.trim() }),
        cache: "no-store",
        credentials: "omit",
        redirect: "error",
        signal: AbortSignal.timeout(8_000),
      });
      if (response.status === 400 || response.status === 422) {
        setError(true);
        setResult("Введите полный адрес с населённым пунктом, улицей и номером дома.");
      } else if (response.status === 429) {
        setError(true);
        setResult("Сейчас слишком много запросов на расчёт. Повторите позже.");
      } else if (response.ok) {
        const quote = await response.json();
        if (quote?.currency !== "RUB"
          || !Number.isSafeInteger(quote.distanceMeters) || quote.distanceMeters < 0
          || !Number.isSafeInteger(quote.amountKopecks) || quote.amountKopecks < 300_000) throw new Error();
        setResult(`Ориентировочная доставка: ${price.format(quote.amountKopecks / 100)} за ${distance.format(quote.distanceMeters / 1_000)} км по дороге в одну сторону.`);
      } else {
        throw new Error();
      }
    } catch {
      setError(true);
      setResult(unavailable);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section aria-label="Расчёт доставки">
      <h2>Доставка</h2>
      <p className={styles.cartNote}>300 ₽/км по дороге в одну сторону, минимум 3 000 ₽. Это оценка, не заказ.</p>
      <form method="post" onSubmit={calculate}>
        <label htmlFor="delivery-address">Точный адрес доставки</label>{" "}
        <input id="delivery-address" type="text" maxLength={256} autoComplete="off" required disabled={loading}
          aria-describedby="delivery-quote-disclosure" value={address}
          onChange={(event) => { setAddress(event.target.value); setResult(""); }} />
        <p id="delivery-quote-disclosure" className={styles.cartNote}>
          При нажатии кнопки адрес отправляется в Яндекс Карты для расчёта. Укажите только адрес, без имени и телефона.
        </p>
        <button className={styles.checkoutOpenButton} type="submit" disabled={loading || !address.trim()}>
          {loading ? "Рассчитываем…" : "Рассчитать доставку"}
        </button>
      </form>
      {result && <p className={error ? styles.feedBanner : styles.addStatus} role={error ? "alert" : "status"}>{result}</p>}
    </section>
  );
}
