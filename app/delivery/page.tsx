import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { getPublishedContent } from "../../lib/site-content";
import { DeliveryCalculator } from "../site-interactions";
import { deliveryRateRubPerKm } from "../site-settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Доставка — Лиственница", description: "Стоимость доставки со склада 41-й км рассчитывается по маршруту и подтверждается менеджером." };

export default async function DeliveryPage() {
  const { fields } = await getPublishedContent();
  return (
    <main>
      <section className="inner-hero page-shell delivery-hero">
        <div className="inner-hero-copy">
          <p className="eyebrow">Доставка со склада 41-й км</p>
          <h1>{fields["delivery.title"] ?? <>Маршрут,<br /><em>который считаем.</em></>}</h1>
          <p>{fields["delivery.intro"] ?? "Стоимость доставки рассчитывается по расстоянию от склада. Перед оформлением менеджер подтвердит маршрут и итоговую сумму."}</p>
          <a className="text-link text-link-dark" href="#delivery-calculation">Как устроен расчёт</a>
        </div>
        <figure className="inner-hero-photo photo-frame">
          <Image src="/images/hero-warehouse.png" alt="Подготовленная партия пиломатериалов на складе" fill preload sizes="(max-width: 760px) 100vw, 53vw" />
        </figure>
      </section>
      <section className="delivery-detail page-shell section-space" id="delivery-calculation">
        <div className="delivery-explainer"><p className="eyebrow">Как считаем</p><h2>Расстояние<br /><em>× ставка за км.</em></h2><p>Сначала подтверждаем маршрут от склада 41-й км. Итоговую стоимость менеджер сообщит до оформления заказа.</p><div className="delivery-formula"><span>ФОРМУЛА</span><strong>расстояние × ставка за км</strong></div><Link className="button button-dark" href="/request">Уточнить доставку</Link></div>
        <DeliveryCalculator rate={deliveryRateRubPerKm} />
      </section>
    </main>
  );
}
