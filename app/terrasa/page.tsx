import Link from "next/link";
import type { Metadata } from "next";
import { resolveBusinessPhone } from "../../lib/business-phone";
import { getPageContent } from "../../lib/site-content";
import { contactConfiguration } from "../contacts/contact-version";
import { MaterialCards, MaterialLanding, MaterialSection } from "../material-landing";
import TerraceColors from "./terrace";
import TerracePrice from "./terrace-price";
import styles from "./terrace.module.css";

export const metadata: Metadata = {
  title: "Террасная доска из лиственницы: гладкая и вельвет | Тонлес",
  description: "Как выбрать террасную доску из лиственницы: сравнение профилей, актуальные цены по размерам и сортам, подбор оттенка и расчёт материала.",
  alternates: { canonical: "https://list.complexmedia.ru/terrasa" },
  robots: { index: false, follow: false },
};

const catalogHref = "/catalog?task=terrace";

const profiles = [
  { title: "Гладкая палубная доска", text: "Рисунок древесины на виду, а на ровной поверхности проще заметить и убрать песок и листву. Подходит, если хочется спокойного настила без выраженного рельефа." },
  { title: "Террасная доска «вельвет»", text: "Продольные канавки делают рисунок настила более выраженным. Сами по себе канавки не гарантируют нескользкую поверхность: для ступеней и зон у воды проверьте свойства выбранного профиля и покрытия." },
];

const planning = [
  { title: "Размеры и раскладка", text: "Измерьте площадку и выберите направление досок. Отметьте ступени, углы и обходы стоек: от раскладки зависят длина, число стыков и запас на раскрой." },
  { title: "Основание и крепёж", text: "Укажите, на что будет уложен настил. Согласуйте схему лаг, зазоры и крепёж для выбранной доски до покупки, а не после доставки." },
  { title: "Сорт и количество", text: "Сравните внешний вид сортов на образцах. При подсчёте досок учитывайте раскрой и целые длины: одинаковая площадь может дать разный объём покупки." },
];

export default async function Page() {
  const { fields, images } = await getPageContent();
  const config = contactConfiguration();
  const phone = resolveBusinessPhone(fields["site.phone"]);
  const hasGallery = Object.keys(images).some((key) => /^gallery\.terraces\.photo[1-4]$/u.test(key));

  return <MaterialLanding
    title="Террасная доска из лиственницы"
    crumb="Терраса"
    eyebrow="Тонлес · Дерево для улицы"
    intro="Подберите доску для террасы, веранды или садовой дорожки. Сравните гладкую поверхность и вельвет, проверьте цены по размерам и выберите оттенок под ваш проект."
    hero={{
      src: "/images/terrace/hero.jpg", alt: "Деревянный настил у загородного дома",
      caption: "Визуализация террасы", position: "56% 55%",
    }}
    highlights={[
      { title: "Два профиля", text: "Гладкая палубная доска и вельвет" },
      { title: "Более 50 оттенков", text: "Окончательный цвет лучше сверить на образце" },
      { title: "Склад на 41-м км МКАД", text: "Самовывоз и доставка" },
    ]}
    price={{
      label: "Показать цены на террасную доску",
      intro: "Розничные цены указаны за единицу из каталога для конкретного профиля, размера и сорта. Фактическое наличие и итоговую стоимость под ваш раскрой уточняйте перед покупкой.",
      content: <TerracePrice />,
    }}
    contact={{
      category: "deck", title: "Рассчитать доску для террасы",
      intro: "Для расчёта пригодятся размеры площадки, направление укладки и выбранный профиль. Если сорт или покрытие ещё не выбраны, начнём с них.",
      config, phone,
    }}
    related={[
      { href: catalogHref, label: "Каталог террасной доски" },
      { href: "/finishing", label: "Отделка и палитра" },
      ...(hasGallery ? [{ href: "/gallery/terraces", label: "Галерея террас" }] : []),
      { href: "/delivery", label: "Условия доставки" },
    ]}
  >
    <MaterialSection id="profiles" eyebrow="Как выбрать" title="Гладкая или вельвет?"
      intro="Сравните фактуру, затем выберите длину и сорт. В карточке товара можно указать площадь и посчитать, сколько целых досок понадобится.">
      <MaterialCards items={profiles} />
      <Link className={styles.sectionLink} href={catalogHref}>Посмотреть доску в каталоге <span aria-hidden="true">↗</span></Link>
    </MaterialSection>

    <MaterialSection id="planning" eyebrow="Перед заказом" title="Что подготовить для расчёта"
      intro="Даже простой план площадки помогает избежать лишних стыков и понять, где понадобятся подрезка и дополнительный крепёж.">
      <MaterialCards items={planning} />
    </MaterialSection>

    <MaterialSection id="colors" eyebrow="Покрытие и цвет" title="Как выбрать оттенок"
      intro="В палитре больше 50 оттенков. Ниже три примера для сравнения. Смотрите образец на лиственнице при том освещении, в котором будет настил, и уточните, подходит ли покрытие для улицы.">
      <TerraceColors />
      <Link className={styles.sectionLink} href="/finishing#palette">Посмотреть подборку оттенков <span aria-hidden="true">↗</span></Link>
    </MaterialSection>
  </MaterialLanding>;
}
