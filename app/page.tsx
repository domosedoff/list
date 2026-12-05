import Image from "next/image";
import Link from "next/link";
import { getPublishedContent } from "../lib/site-content";

export const dynamic = "force-dynamic";

const directions = [
  {
    key: "lumber",
    title: "Пиломатериалы",
    description: "Начнём с назначения, профиля и нужных размеров.",
    image: "/images/direction-lumber.jpg",
    href: "/catalog#lumber",
  },
  {
    key: "facade",
    title: "Фасад и планкен",
    description: "Обсудим профиль, вид поверхности и отделку.",
    image: "/images/direction-facade.jpg",
    href: "/catalog#facade",
  },
  {
    key: "finishing",
    title: "Отделка",
    description: "Шлифование, масло, цвет и брашировка — по согласованию.",
    image: "/images/direction-finishing.jpg",
    href: "/finishing",
  },
] as const;

export default async function Home() {
  const { fields, images } = await getPublishedContent();
  return (
    <main className="site-home">
      <section className="editorial-hero page-shell">
        <div className="editorial-hero-copy">
          <p className="eyebrow"><span className="eyebrow-mark" aria-hidden="true" />{fields["home.eyebrow"] ?? "Лиственница · склад 41-й км"}</p>
          <h1>{fields["home.title"] ?? <>Пиломатериал<br />под задачу.<br /><em>Длина — по<br />партии.</em></>}</h1>
          <p className="editorial-lede">{fields["home.intro"] ?? "Цены показываются только для точных вариантов с актуальной публикацией платформы. Остатки посетителям не раскрываются; проверка корзины не создаёт заказ или резерв."}</p>
          <div className="editorial-actions">
            <Link className="button button-dark" href="/catalog">Выбрать материал</Link>
            <Link className="text-link text-link-dark" href="/request">Обсудить с менеджером</Link>
          </div>
          <p className="editorial-caveat"><span aria-hidden="true">◆</span> Запрос не подтверждает заказ и не резервирует остаток.</p>
        </div>

        <figure className="editorial-hero-visual photo-frame">
          <Image src={images["home.heroPhoto"] ?? "/images/hero-warehouse.png"} unoptimized={Boolean(images["home.heroPhoto"])} alt={fields["home.heroAlt"] ?? (images["home.heroPhoto"] ? "Фото пиломатериалов" : "Иллюстративное изображение штабеля пиломатериалов")} fill preload sizes="(max-width: 760px) 100vw, 52vw" />
          <figcaption className="editorial-image-caption">
            <span>Иллюстрация материала</span>
            <strong>Фактический вид склада и партии может отличаться</strong>
          </figcaption>
        </figure>

        <div className="editorial-hero-footer">
          <span>ЛИСТВЕННИЦА / МОСКВА</span>
          <span>МАТЕРИАЛ · ДЛИНА · ОТДЕЛКА</span>
        </div>
      </section>

      <section className="process-strip" aria-label="Как проходит подбор и оформление">
        <div className="page-shell process-strip-inner">
          <div className="process-strip-heading"><p className="eyebrow">Четыре шага</p><p>От задачи до согласованной доставки</p></div>
          <ol className="process-strip-list">
            <li><span>01</span><div><strong>Материал</strong><small>позиция и профиль</small></div></li>
            <li><span>02</span><div><strong>Длина</strong><small>варианты в карточке товара</small></div></li>
            <li><span>03</span><div><strong>Отделка</strong><small>цвет и фактура</small></div></li>
            <li><span>04</span><div><strong>Доставка</strong><small>маршрут и стоимость</small></div></li>
          </ol>
        </div>
      </section>

      <section className="direction-editorial">
        <div className="page-shell direction-editorial-inner">
          <div className="direction-editorial-heading">
            <div>
              <p className="eyebrow">С чем помогаем разобраться</p>
              <h2>Начните<br /><em>с материала.</em></h2>
            </div>
            <p>Это направления для запроса, не онлайн-каталог с подтверждёнными остатками.</p>
          </div>
          <div className="material-card-grid">
            {directions.map((item) => {
              const image = images[`home.${item.key}Photo`];
              return (
              <Link className="material-card" href={item.href} key={item.href}>
                <figure className="material-card-image photo-frame">
                  <Image src={image ?? item.image} unoptimized={Boolean(image)} alt="" fill sizes="(max-width: 760px) 100vw, 33vw" />
                  <figcaption>Иллюстрация</figcaption>
                </figure>
                <div className="material-card-copy">
                  <h3>{fields[`home.${item.key}Title`] ?? item.title}</h3>
                  <p>{fields[`home.${item.key}Description`] ?? item.description}</p>
                  <span className="material-card-link">Подробнее</span>
                </div>
              </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="finish-feature-editorial page-shell section-space">
        <div className="finish-feature-editorial-copy">
          <p className="eyebrow">Материал и поверхность</p>
          <h2>{fields["home.finishTitle"] ?? <>Отделку выбирают<br /><em>вместе с доской.</em></>}</h2>
          <p>{fields["home.finishBody"] ?? "Можно обсудить шлифование, масло, цвет и брашировку. Доступность, состав и стоимость конкретной обработки менеджер подтвердит отдельно."}</p>
          <ul className="finish-options" aria-label="Варианты отделки для обсуждения">
            <li>Шлифование</li><li>Масло и цвет</li><li>Брашировка</li>
          </ul>
          <Link className="button button-outline" href="/finishing">Об отделке</Link>
        </div>
        <figure className="finish-feature-editorial-image photo-frame">
          <Image src={images["home.finishPhoto"] ?? "/images/finishing-oil.png"} unoptimized={Boolean(images["home.finishPhoto"])} alt={images["home.finishPhoto"] ? "Фото отделки" : "Иллюстрация нанесения покрытия на деревянную поверхность"} fill sizes="(max-width: 760px) 100vw, 49vw" />
          <figcaption className="editorial-image-caption editorial-image-caption-light">
            <span>Иллюстрация обработки</span>
            <strong>Итог согласуется по выбранному материалу</strong>
          </figcaption>
        </figure>
      </section>

      <section className="editorial-contact">
        <div className="page-shell editorial-contact-inner">
          <div><p className="eyebrow eyebrow-light">Есть проект?</p><h2>Соберём запрос<br /><em>по параметрам.</em></h2></div>
          <div className="editorial-contact-copy">
            <p>Опишите материал, размеры, длину партии, отделку и доставку — насколько знаете. Менеджер уточнит, что нужно проверить.</p>
            <Link className="button button-light" href="/request">Открыть форму</Link>
            <small>Тестовая версия: форма пока не отправляет данные.</small>
          </div>
        </div>
      </section>
    </main>
  );
}
