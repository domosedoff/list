import { Breadcrumbs } from "../breadcrumbs";
import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { getPageContent } from "../../lib/site-content";
import defaults from "../../lib/site-content-defaults.json";
import FinishEstimate from "./finish-estimate";
import { FinishingOptions } from "./finishing-options";
import { gnaturePalette, toneCode, tones } from "./colors";
import { ToneSample } from "./tone-sample";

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
    <div className="page-shell"><Breadcrumbs items={[{ label: "Отделка" }]} /></div>
      <section className="inner-hero page-shell finishing-hero">
        <div className="inner-hero-copy">
          <p className="eyebrow">{fields["finishing.eyebrow"] ?? defaults["finishing.eyebrow"]}</p>
          <h1>{fields["finishing.title"] ?? <>Почувствовать<br /><em>рисунок дерева.</em></>}</h1>
          <p>{fields["finishing.intro"] ?? "Согласуем поверхность и цвет вместе с выбранной партией. Набор покрытий, срок и стоимость обработки подтверждаются отдельно."}</p>
          <Link className="button button-dark" href="/request?category=%D0%9E%D1%82%D0%B4%D0%B5%D0%BB%D0%BA%D0%B0">Обсудить отделку</Link>
        </div>
        <figure className="inner-hero-photo photo-frame">
          <Image src={images["finishing.photo"] ?? "/images/finishing-oil.png"} unoptimized={Boolean(images["finishing.photo"])} alt={images["finishing.photo"] ? "Фото отделки" : "Нанесение масла на поверхность доски"} fill preload sizes="(max-width: 760px) 100vw, 53vw" />
        </figure>
      </section>

      <FinishingOptions />

      <section className="finish-process page-shell section-space" id="palette">
        <div className="section-heading"><div><p className="eyebrow">Палитра</p><h2>12 оттенков Gnature</h2></div><p className="section-intro">Подборка из коллекции «Вокруг цвета. Фасады». Здесь показаны выкрасы на дереве от Gnature. Больше оттенков — в <a href={gnaturePalette} target="_blank" rel="noopener noreferrer">каталоге производителя</a>.</p></div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,13rem),1fr))",gap:"1.25rem"}}>
          {tones.map((tone) => <Link href={"/finishing/" + tone[0]} key={tone[0]} style={{display:"grid",gap:".45rem"}}><ToneSample tone={tone} /><strong>{tone[1]}</strong><small>{toneCode(tone[0])}</small></Link>)}
        </div>
      </section>

      <section className="finish-process page-shell section-space" id="workshop">
        <div className="section-heading"><div><p className="eyebrow">Подготовка и покрытие</p><h2>Как готовят древесину к отделке</h2></div><p className="section-intro">Сначала смотрят на поверхность и рисунок волокон, затем подбирают покрытие и сравнивают оттенок на доске при разном освещении. Возможность обработки и срок согласуются на конкретную партию.</p></div>
        <figure style={{margin:0}}><Image src="/images/finishing-workshop.webp" unoptimized alt="Визуализация участка подготовки и отделки древесины" width={1400} height={933} style={{width:"100%",height:"auto",borderRadius:".4rem"}} /><figcaption>Визуализация процесса, не фотография производства «Лиственницы».</figcaption></figure>
      </section>

      <FinishEstimate />

      <section className="finish-process page-shell section-space">
        <div className="section-heading"><div><p className="eyebrow">От выбора к результату</p><h2>{fields["finishing.processTitle"] ?? defaults["finishing.processTitle"]}</h2></div><p className="section-intro">{fields["finishing.processIntro"] ?? defaults["finishing.processIntro"]}</p></div>
        <div className="process-list">
          {stages.map((stage, index) => <article className="process-step" key={stage.number}><span>{stage.number}</span><div><h3>{fields[`finishing.step${index + 1}Title` as "finishing.step1Title" | "finishing.step2Title" | "finishing.step3Title"] ?? stage.title}</h3><p>{fields[`finishing.step${index + 1}Text` as "finishing.step1Text" | "finishing.step2Text" | "finishing.step3Text"] ?? stage.text}</p></div></article>)}
        </div>
        <div className="finish-callout"><p>{fields["finishing.priceNote"] ?? defaults["finishing.priceNote"]}</p><Link className="text-link text-link-dark" href="/request?category=samples">Запросить образец</Link></div>
      </section>
    </main>
  );
}
