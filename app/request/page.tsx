import Link from "next/link";
import type { Metadata } from "next";
import { ContactFeedback } from "../contacts/contact-controls";
import { contactConfiguration } from "../contacts/contact-version";
import { resolveBusinessPhone } from "../../lib/business-phone";
import { getPageContent } from "../../lib/site-content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Подбор материала — Лиственница", description: "Запросите расчёт стоимости пиломатериалов: укажите задачу, размеры и примерный объём." };

export default async function RequestPage({ searchParams }: { searchParams: Promise<{ category?: string | string[] }> }) {
  const [{ category }, { fields }] = await Promise.all([searchParams, getPageContent()]);
  const config = contactConfiguration();
  const selectedCategory = typeof category === "string" && /^[a-z-]{1,30}$/u.test(category) ? category : undefined;
  return (
    <main className="request-page">
      <section className="request-page-inner page-shell section-space">
        <div className="request-page-copy"><p className="eyebrow eyebrow-light">Склад 41-й км</p><h1>Расчёт<br /><em>стоимости.</em></h1><p>Поможем подобрать материал, сорт, размер и отделку. Укажите задачу и примерный объём. {config ? "Это запрос менеджеру, не заказ и не резерв товара." : "Материал и стоимость можно уточнить у менеджера по телефону."}</p><div className="request-promise"><span aria-hidden="true">↳</span><strong>В каталоге показываются только опубликованные розничные цены платформы.</strong></div><Link className="request-back" href="/catalog">Вернуться к каталогу</Link></div>
        <div className="request-form-panel"><ContactFeedback config={config} phone={resolveBusinessPhone(fields["site.phone"])} category={selectedCategory} /></div>
      </section>
    </main>
  );
}
