import Link from "next/link";
import type { Metadata } from "next";
import { getPublishedContent } from "../../lib/site-content";
import { businessPhone } from "../../lib/business-phone";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Контакты — Лиственница", description: "Свяжитесь по вопросу ассортимента, длины партии, отделки и доставки со склада 41-й км." };

export default async function ContactsPage() {
  const { fields } = await getPublishedContent();
  return (
    <main>
      <section className="contacts-page page-shell section-space">
        <div className="contacts-heading"><p className="eyebrow">Лиственница · Москва</p><h1>{fields["contacts.title"] ?? <>Склад<br /><em>41-й км.</em></>}</h1><p>{fields["contacts.intro"] ?? "Перед поездкой уточните у менеджера точный адрес, маршрут и наличие нужной партии."}</p><a className="button button-dark" href={businessPhone.href}>{businessPhone.label}</a></div>
        <div className="contacts-card"><span className="contacts-mark" aria-hidden="true">Л</span><div><span className="eyebrow">Точка выдачи</span><h2>Склад 41-й км</h2><p>Перед поездкой позвоните, чтобы уточнить въезд на склад и график работы.</p></div><div className="contacts-rule"></div><p className="contacts-help">Нужны размер, длина или отделка? <Link href="/request">Опишите задачу менеджеру</Link></p></div>
      </section>
    </main>
  );
}
