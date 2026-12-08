import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { getPageContent } from "../../lib/site-content";
import defaults from "../../lib/site-content-defaults.json";
import { AddressDelivery } from "../cart/address-delivery";
import { deliveryReady } from "../../lib/site-delivery";
import { deliveryRateRubPerKm, deliveryMinimumRub } from "../site-settings";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { fields } = await getPageContent();
  return { title: fields["seo.deliveryTitle"] ?? defaults["seo.deliveryTitle"],
    description: fields["seo.deliveryDescription"] ?? defaults["seo.deliveryDescription"] };
}

export default async function DeliveryPage() {
  const { fields, images } = await getPageContent();
  return (
    <main>
      <section className="inner-hero page-shell delivery-hero">
        <div className="inner-hero-copy">
          <p className="eyebrow">{fields["delivery.eyebrow"] ?? defaults["delivery.eyebrow"]}</p>
          <h1>{fields["delivery.title"] ?? <>Маршрут,<br /><em>который считаем.</em></>}</h1>
          <p>{fields["delivery.intro"] ?? "Стоимость доставки рассчитывается по расстоянию от склада. Перед оформлением менеджер подтвердит маршрут и итоговую сумму."}</p>
          <a className="text-link text-link-dark" href="#delivery-calculation">Как устроен расчёт</a>
        </div>
        <figure className="inner-hero-photo photo-frame">
          <Image src={images["delivery.photo"] ?? "/images/hero-warehouse.png"} unoptimized={Boolean(images["delivery.photo"])} alt="Подготовленная партия пиломатериалов на складе" fill preload sizes="(max-width: 760px) 100vw, 53vw" />
        </figure>
      </section>
      <section className="delivery-detail page-shell section-space" id="delivery-calculation">
        <div className="delivery-explainer"><p className="eyebrow">Как считаем</p><h2>Расстояние<br /><em>× ставка за км.</em></h2><p>{fields["delivery.detail"] ?? defaults["delivery.detail"]}</p><div className="delivery-formula"><span>ФОРМУЛА</span><strong>{deliveryRateRubPerKm} ₽/км · минимум {new Intl.NumberFormat("ru-RU").format(deliveryMinimumRub)} ₽</strong></div><Link className="button button-dark" href="/request">Уточнить доставку</Link></div>
        <AddressDelivery ready={process.env.LIST_SITE_CHECKOUT_ENABLED === "true" && deliveryReady()} />
      </section>
    </main>
  );
}
