import { Breadcrumbs } from "../breadcrumbs";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title:"Как выбрать материал — Лиственница",
  description:"Разница между прямым и скошенным планкеном, подбор террасной доски и сравнение пород.",
  robots:{index:false,follow:true},
};

export default function GuidesPage(){
  return <main className="page-shell section-space">
    <Breadcrumbs items={[{ label: "Как выбрать доску" }]} />
    <p className="eyebrow">Материалы и монтаж</p>
    <h1>Как выбрать доску</h1>
    <p>Начните с места применения и условий эксплуатации. Породу, сорт, размеры и отделку легче сравнивать, когда понятно, где будет работать материал.</p>
    <section className="material-card-grid" aria-label="Руководства по подбору">
      <article className="material-card" id="planken">
        <div className="material-card-copy"><h2>Прямой или скошенный планкен?</h2>
          <p>У прямого планкена кромки прямые, и зазор между досками заметнее. У скошенного кромки наклонены, поэтому стык выглядит иначе. Приложите два образца так, как они будут стоять на фасаде, и сравните их при дневном свете.</p>
          <p>Перед покупкой уточните полезную ширину, крепёж и схему зазоров для вашей системы монтажа.</p>
          <Link className="material-card-link" href="/directions/facade">К подбору фасада →</Link></div>
      </article>
      <article className="material-card" id="deck">
        <div className="material-card-copy"><h2>Толщина доски для террасы на грунте</h2>
          <p>Доску подбирают не отдельно от основания. Сначала определите опоры, основание, шаг лаг и отвод воды. Для террасы с нагрузкой или сложным основанием размеры лучше сверить с проектом и требованиями производителя.</p>
          <p>Затем сравните гладкую доску и вельвет на образцах, в том числе по уходу за поверхностью.</p>
          <a className="material-card-link" href="/terrasa.html">К подбору террасы →</a></div>
      </article>
      <article className="material-card" id="species">
        <div className="material-card-copy"><h2>Как сравнивать породы</h2>
          <p><strong>Лиственница:</strong> начните с неё при подборе террасы или фасада, но проверьте покрытие и условия ухода.</p>
          <p><strong>Ангарская сосна и ель:</strong> сравните образцы для стен и потолка по цвету, сучкам и рисунку.</p>
          <p><strong>Дуб:</strong> запросите образец для пола или интерьерных деталей, если важны плотная фактура и выраженный рисунок.</p>
          <p>Наличие конкретной породы, сорта и длины смотрите в каталоге или уточняйте у менеджера.</p>
          <Link className="material-card-link" href="/catalog">Открыть каталог →</Link></div>
      </article>
    </section>
  </main>;
}
