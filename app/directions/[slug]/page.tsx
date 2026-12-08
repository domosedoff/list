import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { resolveBusinessPhone } from "../../../lib/business-phone";
import { getPageContent } from "../../../lib/site-content";

type Direction = {
  title: string;
  eyebrow: string;
  intro: string;
  picture: string;
  alt: string;
  catalog?: { href: string; label: string };
  steps: readonly (readonly [string, string])[];
};

const directions: Record<string, Direction> = {
  facade: {
    title: "Дерево для фасада",
    eyebrow: "Фасад · наружная отделка",
    intro: "Сравните профили планкена и подберите длину для вашей раскладки. Покрытие и оттенок лучше согласовать на образце, при дневном свете.",
    picture: "/images/direction-facade.jpg",
    alt: "Пример фасада с деревянной обшивкой",
    catalog: { href: "/catalog?family=" + encodeURIComponent("Планкен"), label: "Посмотреть планкен" },
    steps: [
      ["Профиль и раскладка", "Начните с чертежа или фото фасада. Укажите, как будут идти доски, где окна, углы и стыки."],
      ["Рабочая ширина и длина", "При расчёте учитывайте видимую ширину, зазоры, подрезку и раскрой. Не ориентируйтесь только на площадь стены."],
      ["Оттенок и покрытие", "Решите, нужен ли натуральный тон или цвет. Тип покрытия и способ монтажа подтвердите для выбранного материала."],
    ],
  },
  floor: {
    title: "Деревянный пол внутри",
    eyebrow: "Пол · интерьер",
    intro: "Подберите половую или паркетную доску под ваш интерьер. Проверьте размеры, а сорт и оттенок оцените на образце.",
    picture: "/images/profile-flooring-larch-20261124.png",
    alt: "Пример профиля половой доски из лиственницы",
    catalog: { href: "/catalog?task=indoorFloor", label: "Посмотреть доску для пола" },
    steps: [
      ["Размер комнаты", "Снимите размеры по стенам и укажите направление укладки. Для комнаты сложной формы пригодится план с нишами."],
      ["Размер доски", "Сравните рабочую ширину и длины: от них зависят количество стыков и подрезка."],
      ["Основание и отделка", "Сообщите, на какое основание планируете укладку. Совместимость с тёплым полом и покрытием уточните до заказа."],
    ],
  },
  ceiling: {
    title: "Дерево для потолка",
    eyebrow: "Потолок · интерьер",
    intro: "Подберите вагонку под размеры помещения и рисунок обшивки. Сорт, оттенок и способ отделки можно сравнить на образцах.",
    picture: "/images/profile-wagon-larch-20261124.png",
    alt: "Пример профиля вагонки из лиственницы",
    catalog: { href: "/catalog?family=" + encodeURIComponent("Вагонка"), label: "Посмотреть вагонку" },
    steps: [
      ["Направление обшивки", "Размеры потолка и направление досок помогут понять, какие длины нужны и где будут стыки."],
      ["Рисунок поверхности", "Сравните профиль и сорт: оцените вид швов, рисунок волокон и сучки на образце."],
      ["Монтаж и покрытие", "Если есть подрезка под светильники или ниши, отметьте их на схеме. Решение по креплению согласуйте с монтажником."],
    ],
  },
  "false-beams": {
    title: "Фальшбалки по вашему эскизу",
    eyebrow: "Отдельная услуга · по размерам",
    intro: "Фальшбалки считаем отдельно от складского каталога. Подготовьте эскиз с размерами или фото, а по телефону уточните, куда его отправить для расчёта.",
    picture: "/images/direction-lumber.jpg",
    alt: "Пример деревянного материала для обсуждения отделки",
    steps: [
      ["Эскиз и габариты", "Укажите длину, ширину, высоту и количество. Если нужно обойти существующий элемент, добавьте его размеры."],
      ["Фото и желаемая отделка", "Приложите к эскизу фото помещения или пример оттенка. Отметьте, какие стороны должны быть видимыми."],
      ["Условия и расчёт", "Возможность изготовления, цену, сроки и условия отгрузки подтверждаем после просмотра эскиза."],
    ],
  },
};

export const dynamic = "force-dynamic";

function getDirection(slug: string): Direction {
  if (!Object.hasOwn(directions, slug)) notFound();
  return directions[slug];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const item = getDirection((await params).slug);
  return { title: item.title + " — Лиственница", description: item.intro, robots: { index: false, follow: false } };
}

export default async function DirectionPage({ params }: { params: Promise<{ slug: string }> }) {
  const item = getDirection((await params).slug);
  const { fields } = await getPageContent();
  const phone = resolveBusinessPhone(fields["site.phone"]);
  return (
    <main>
      <section className="inner-hero page-shell">
        <div className="inner-hero-copy">
          <p className="eyebrow">{item.eyebrow}</p>
          <h1>{item.title}</h1>
          <p>{item.intro}</p>
          {item.catalog
            ? <Link className="button button-dark" href={item.catalog.href}>{item.catalog.label}</Link>
            : <a className="button button-dark" href={phone.href}>Позвонить: {phone.label}</a>}
        </div>
        <figure className="inner-hero-photo photo-frame">
          <Image src={item.picture} alt={item.alt} fill sizes="(max-width: 760px) 100vw, 53vw" />
        </figure>
      </section>
      <section className="finish-process page-shell section-space">
        <div className="section-heading">
          <div><p className="eyebrow">До расчёта</p><h2>Что подготовить</h2></div>
          <p className="section-intro">С этими данными проще подобрать материал или обсудить заказ.</p>
        </div>
        <div className="process-list">
          {item.steps.map(([title, detail], index) => (
            <article key={title} className="process-step"><span>0{index + 1}</span><div><h3>{title}</h3><p>{detail}</p></div></article>
          ))}
        </div>
        <div className="finish-callout"><p>Нужна помощь с параметрами? Свяжитесь с менеджером.</p><a className="text-link text-link-dark" href={phone.href}>{phone.label}</a></div>
      </section>
    </main>
  );
}
