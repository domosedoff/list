import Link from "next/link";
import type { Metadata } from "next";
import { getPageContent } from "../../lib/site-content";
import defaults from "../../lib/site-content-defaults.json";
import Image from "next/image";
import { resolveBusinessPhone } from "../../lib/business-phone";
import { deliveryOrigin } from "../site-settings";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { fields } = await getPageContent();
  return { title: fields["seo.contactsTitle"] ?? defaults["seo.contactsTitle"],
    description: fields["seo.contactsDescription"] ?? defaults["seo.contactsDescription"] };
}

export default async function ContactsPage() {
  const { fields, images } = await getPageContent();
  const businessPhone = resolveBusinessPhone(fields["site.phone"]);
  const pickupRoute = "https://yandex.ru/maps/?rtt=auto&rtext=" + encodeURIComponent("~" + deliveryOrigin);
  return (
    <main>
      <section className="contacts-page page-shell section-space">
        <div className="contacts-heading"><p className="eyebrow">{fields["contacts.eyebrow"] ?? defaults["contacts.eyebrow"]}</p><h1>{fields["contacts.title"] ?? <>Склад<br /><em>41-й км.</em></>}</h1><p>{fields["contacts.intro"] ?? "Позвоните, чтобы уточнить наличие нужной партии или обсудить доставку."}</p><a className="button button-dark" href={businessPhone.href}>{businessPhone.label}</a></div>
        <div className="contacts-card">
          <span className="contacts-mark" aria-hidden="true">Л</span>
          <div>
            <span className="eyebrow">Точка выдачи</span>
            <h2>{fields["contacts.warehouse"] ?? defaults["contacts.warehouse"]}</h2>
            <p><strong>Самовывоз: рынок, 41-й км МКАД.</strong><br />Координаты: {deliveryOrigin.replace(",", ", ")}.</p>
            <p>{fields["contacts.visit"] ?? defaults["contacts.visit"]}</p>
            <a className="button button-dark" href={pickupRoute} target="_blank" rel="noopener noreferrer">Построить маршрут в Яндекс Картах ↗</a>
          </div>
          {images["contacts.photo"] && <Image src={images["contacts.photo"]} alt="Фото точки выдачи" width={540} height={300} style={{ maxWidth: "100%", height: "auto" }} unoptimized />}
          <div className="contacts-rule"></div>
          <p className="contacts-help">На объект вместо самовывоза? <Link href="/delivery">Условия доставки</Link></p>
        </div>
      </section>
    </main>
  );
}
