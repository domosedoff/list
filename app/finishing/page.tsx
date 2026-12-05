import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { getPublishedContent } from "../../lib/site-content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Отделка дерева — Лиственница", description: "Обсудите шлифование, масляную обработку, цвет и брашировку деревянных изделий." };

const stages = [
  { number: "01", title: "Подготовка поверхности", text: "Обсудим шлифование и желаемую фактуру выбранного материала." },
  { number: "02", title: "Масло и цвет", text: "Подберём оттенок и тип покрытия по образцу. Конкретный состав подтвердит менеджер." },
  { number: "03", title: "Брашировка", text: "Если нужна выраженная текстура, уточним возможность и параметры обработки." },
];

export default async function FinishingPage() {
  const { fields, images } = await getPublishedContent();
  return (
    <main>
      <section className="inner-hero page-shell finishing-hero">
        <div className="inner-hero-copy">
          <p className="eyebrow">Отделка · цвет · фактура</p>
          <h1>{fields["finishing.title"] ?? <>Почувствовать<br /><em>рисунок дерева.</em></>}</h1>
          <p>{fields["finishing.intro"] ?? "Согласуем поверхность и цвет вместе с выбранной партией. Набор покрытий, срок и стоимость обработки подтверждаются отдельно."}</p>
          <Link className="button button-dark" href="/request?category=%D0%9E%D1%82%D0%B4%D0%B5%D0%BB%D0%BA%D0%B0">Обсудить отделку</Link>
        </div>
        <figure className="inner-hero-photo photo-frame">
          <Image src={images["finishing.photo"] ?? "/images/finishing-oil.png"} unoptimized={Boolean(images["finishing.photo"])} alt={images["finishing.photo"] ? "Фото отделки" : "Нанесение масла на поверхность доски"} fill preload sizes="(max-width: 760px) 100vw, 53vw" />
          <figcaption className="photo-index">Иллюстрация отделки</figcaption>
        </figure>
      </section>

      <section className="finish-process page-shell section-space">
        <div className="section-heading"><div><p className="eyebrow">От выбора к результату</p><h2>Три вещи обсудим заранее</h2></div><p className="section-intro">Не обещаем цвет по экрану: итог согласуется по образцу и выбранному материалу.</p></div>
        <div className="process-list">
          {stages.map((stage) => <article className="process-step" key={stage.number}><span>{stage.number}</span><div><h3>{stage.title}</h3><p>{stage.text}</p></div></article>)}
        </div>
        <div className="finish-callout"><p>Стоимость отделки зависит от материала и согласованной обработки. До подключения расчёта в заказе цена на сайте не показывается.</p><Link className="text-link text-link-dark" href="/request">Описать задачу</Link></div>
      </section>
    </main>
  );
}
