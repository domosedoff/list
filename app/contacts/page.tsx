import Link from "next/link";
import type { Metadata } from "next";
import { getPublishedContent } from "../../lib/site-content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Контакты — Лиственница", description: "Свяжитесь по вопросу ассортимента, длины партии, отделки и доставки со склада 41-й км." };

export default async function ContactsPage() {
  const { fields } = await getPublishedContent();
  return (
    <main>
      <section className="contacts-page page-shell section-space">
        <div className="contacts-heading"><p className="eyebrow">Лиственница · Москва</p><h1>{fields["contacts.title"] ?? <>Склад<br /><em>41-й км.</em></>}</h1><p>{fields["contacts.intro"] ?? "Перед поездкой уточните у менеджера точный адрес, маршрут и наличие нужной партии."}</p><Link className="button button-dark" href="/request">Связаться через форму</Link></div>
        <div className="contacts-card"><span className="contacts-mark" aria-hidden="true">Л</span><div><span className="eyebrow">Точка выдачи</span><h2>Склад 41-й км</h2><p>Точный адрес, график работы и телефон пока не внесены: публичные источники расходятся. Мы добавим подтверждённые контакты в следующую версию сайта.</p></div><div className="contacts-rule"></div><p className="contacts-help">Нужны размер, длина или отделка? <Link href="/request">Опишите задачу менеджеру</Link></p></div>
      </section>
    </main>
  );
}
