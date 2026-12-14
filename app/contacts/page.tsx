import { Breadcrumbs } from "../breadcrumbs";
import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { getPageContent } from "../../lib/site-content";
import defaults from "../../lib/site-content-defaults.json";
import { resolveBusinessPhone } from "../../lib/business-phone";
import { deliveryOrigin } from "../site-settings";
import { ContactFeedback, PickupMap } from "./contact-controls";
import { contactConfiguration } from "./contact-version";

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
  const point = deliveryOrigin.split(",").reverse().join(",");
  const map = new URL("https://yandex.ru/map-widget/v1/");
  map.search = new URLSearchParams({ ll: point, pt: point + ",pm2rdm", z: "16" }).toString();
  const heading = fields["contacts.title"];
  const companyHeading = heading && !/^склад\b|41[\s‑–-]*[йк]/iu.test(heading) ? heading : "Дерево, которое подходит вашему проекту";
  return (
    <main>
    <div className="page-shell"><Breadcrumbs items={[{ label: "Контакты" }]} /></div>
      <section className="contacts-page contacts-page-rework page-shell section-space">
        <div className="contacts-heading">
          <p className="eyebrow">{fields["contacts.eyebrow"] ?? defaults["contacts.eyebrow"]}</p>
          <h1>{companyHeading}</h1>
          <p>Подбираем пиломатериалы для фасадов, террас и интерьеров. Поможем сравнить профили, сорта и покрытия, рассчитать объём и выбрать то, за что действительно стоит платить.</p>
          <p>До заказа можно сравнить цены в каталоге, уточнить наличие конкретной партии и согласовать отделку. Если для вашей задачи подойдёт более доступный вариант, подскажем, на чём можно сэкономить.</p>
          <div className="contacts-actions">
            <a className="button button-dark" href={businessPhone.href}>{businessPhone.label}</a>
            <Link className="button button-outline" href="/catalog">Смотреть каталог</Link>
          </div>
        </div>
        <div className="contacts-panels">
          <div className="contacts-card">
            <p className="eyebrow">Самовывоз</p>
            <h2>{fields["contacts.warehouse"] ?? defaults["contacts.warehouse"]}</h2>
            <p><strong>Рынок, 41-й км МКАД.</strong> {fields["contacts.visit"] ?? defaults["contacts.visit"]}</p>
            {images["contacts.photo"] && <Image src={images["contacts.photo"]} alt="Фото точки выдачи" width={540} height={300} style={{ maxWidth: "100%", height: "auto" }} unoptimized />}
            <div className="contacts-map-panel"><PickupMap src={map.toString()} /></div>
            <p className="contacts-help"><a href={pickupRoute} target="_blank" rel="noopener noreferrer">Построить маршрут в Яндекс Картах ↗</a></p>
            <p className="contacts-help">На объект вместо самовывоза? <Link href="/delivery">Условия доставки</Link></p>
          </div>
          <div className="contacts-card">
            <p className="eyebrow">Обратная связь</p>
            <h2>Запросить расчёт стоимости</h2>
            <ContactFeedback config={contactConfiguration()} phone={businessPhone} />
          </div>
        </div>
      </section>
    </main>
  );
}
