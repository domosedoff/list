import { Breadcrumbs } from "../breadcrumbs";
import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { getPageContent } from "../../lib/site-content";
import defaults from "../../lib/site-content-defaults.json";
import { AddressDelivery } from "../cart/address-delivery";
import { deliveryReady } from "../../lib/site-delivery";
import { warehouseEstimateEnabled } from "../../lib/site-warehouse-estimate";
import { WarehouseEstimate } from "./warehouse-estimate";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { fields } = await getPageContent();
  return { title: fields["seo.deliveryTitle"] ?? defaults["seo.deliveryTitle"],
    description: fields["seo.deliveryDescription"] ?? defaults["seo.deliveryDescription"] };
}

export default async function DeliveryPage() {
  const { fields, images } = await getPageContent();
  const useWarehouseEstimate = warehouseEstimateEnabled();
  return (
    <main>
    <div className="page-shell"><Breadcrumbs items={[{ label: "Доставка" }]} /></div>
      <section className="inner-hero page-shell delivery-hero">
        <div className="inner-hero-copy">
          <p className="eyebrow">{fields["delivery.eyebrow"] ?? defaults["delivery.eyebrow"]}</p>
          <h1>{<>Доставка<br /><em>до объекта.</em></>}</h1>
          <p>{"Укажите адрес и посмотрите предварительную стоимость доставки."}</p>
          <a className="text-link text-link-dark" href="#delivery-calculation">Рассчитать доставку</a>
        </div>
        <figure className="inner-hero-photo photo-frame">
          <Image src={images["delivery.photo"] ?? "/images/hero-warehouse.png"} unoptimized={Boolean(images["delivery.photo"])} alt="Подготовленная партия пиломатериалов на складе" fill preload sizes="(max-width: 760px) 100vw, 53vw" />
        </figure>
      </section>
      <section className="delivery-detail page-shell section-space" id="delivery-calculation">
        <div className="delivery-explainer"><p className="eyebrow">Перед заказом</p><h2>Стоимость<br /><em>доставки.</em></h2><p>Калькулятор показывает предварительную сумму. Менеджер уточнит объём заказа, подходящую машину и условия подъезда. Разгрузка в расчёт не входит.</p><Link className="button button-dark" href="/request">Уточнить доставку</Link></div>
        {useWarehouseEstimate ? <WarehouseEstimate /> : <AddressDelivery ready={process.env.LIST_SITE_CHECKOUT_ENABLED === "true" && deliveryReady()} />}
      </section>
    </main>
  );
}
