import Link from "next/link";
import type { Metadata } from "next";
import { RequestForm } from "../site-interactions";

export const metadata: Metadata = { title: "Запрос материала — Лиственница", description: "Оставьте запрос на подбор пиломатериала, длины партии, отделки или доставки." };

export default function RequestPage() {
  return (
    <main className="request-page">
      <section className="request-page-inner page-shell section-space">
        <div className="request-page-copy"><p className="eyebrow eyebrow-light">Склад 41-й км</p><h1>Расскажите,<br /><em>что строите.</em></h1><p>Укажите материал, размер, длину и отделку — насколько знаете. Менеджер проверит доступную партию и уточнит детали.</p><div className="request-promise"><span aria-hidden="true">↳</span><strong>Отправка формы не оформляет заказ и не резервирует товар.</strong></div><Link className="request-back" href="/catalog">Вернуться к направлениям</Link></div>
        <div className="request-form-panel"><RequestForm /></div>
      </section>
    </main>
  );
}
