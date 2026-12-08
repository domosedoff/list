import Link from "next/link";
import type { Metadata } from "next";
import { ContactFeedback } from "../contacts/contact-controls";
import { contactPolicyVersion } from "../contacts/contact-version";
import { businessPhone } from "../../lib/business-phone";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Подбор материала — Лиственница", description: "Онлайн-заявка не подключена; здесь указано, как сейчас работает каталог и проверка корзины." };

export default function RequestPage() {
  return (
    <main className="request-page">
      <section className="request-page-inner page-shell section-space">
        <div className="request-page-copy"><p className="eyebrow eyebrow-light">Склад 41-й км</p><h1>Подбор<br /><em>материала.</em></h1><p>Поможем подобрать материал, сорт, размер и отделку. Обращение не оформляет заказ и не резервирует товар.</p><div className="request-promise"><span aria-hidden="true">↳</span><strong>В каталоге показываются только опубликованные розничные цены платформы.</strong></div><Link className="request-back" href="/catalog">Вернуться к каталогу</Link></div>
        <div className="request-form-panel"><ContactFeedback version={contactPolicyVersion()} phone={businessPhone} /></div>
      </section>
    </main>
  );
}
