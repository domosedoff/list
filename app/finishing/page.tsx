import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { getPageContent } from "../../lib/site-content";
import defaults from "../../lib/site-content-defaults.json";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { fields } = await getPageContent();
  return { title: fields["seo.finishingTitle"] ?? defaults["seo.finishingTitle"],
    description: fields["seo.finishingDescription"] ?? defaults["seo.finishingDescription"] };
}

const stages = [
  { number: "01", title: "Подготовка поверхности", text: "Обсудим шлифование и желаемую фактуру выбранного материала." },
  { number: "02", title: "Масло и цвет", text: "Подберём оттенок и тип покрытия по образцу. Конкретный состав подтвердит менеджер." },
  { number: "03", title: "Брашировка", text: "Если нужна выраженная текстура, уточним возможность и параметры обработки." },
];

export default async function FinishingPage() {
  const { fields, images } = await getPageContent();
  return (
    <main>
      <section className="inner-hero page-shell finishing-hero">
        <div className="inner-hero-copy">
          <p className="eyebrow">{fields["finishing.eyebrow"] ?? defaults["finishing.eyebrow"]}</p>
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
        <div className="section-heading"><div><p className="eyebrow">От выбора к результату</p><h2>{fields["finishing.processTitle"] ?? defaults["finishing.processTitle"]}</h2></div><p className="section-intro">{fields["finishing.processIntro"] ?? defaults["finishing.processIntro"]}</p></div>
        <div className="process-list">
          {stages.map((stage, index) => <article className="process-step" key={stage.number}><span>{stage.number}</span><div><h3>{fields[`finishing.step${index + 1}Title` as "finishing.step1Title" | "finishing.step2Title" | "finishing.step3Title"] ?? stage.title}</h3><p>{fields[`finishing.step${index + 1}Text` as "finishing.step1Text" | "finishing.step2Text" | "finishing.step3Text"] ?? stage.text}</p></div></article>)}
        </div>
        <div className="finish-callout"><p>{fields["finishing.priceNote"] ?? defaults["finishing.priceNote"]}</p><Link className="text-link text-link-dark" href="/request">Описать задачу</Link></div>
      </section>
    </main>
  );
}
