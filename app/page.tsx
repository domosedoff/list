import Image from "next/image";
import Link from "next/link";
import HomeFamilyPicker from "./home-family-picker";
import { selectCatalogFamilyImages } from "../lib/site-family-images";
import defaults from "../lib/site-content-defaults.json";
import { getPageContent } from "../lib/site-content";
import { resolveBusinessPhone } from "../lib/business-phone";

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
    href: "/directions/facade",
  },
  {
    key: "finishing",
    title: "Отделка",
    description: "Шлифование, масло, цвет и брашировка — по согласованию.",
    image: "/images/direction-finishing.jpg",
    href: "/finishing",
  },
] as const;

const tasks = [
  { key: "terrace", field: "terrace", image: "/images/terrace/hero.jpg", href: "/terrasa.html" },
  { key: "indoorFloor", field: "indoorFloor", href: "/directions/floor", image: "/images/profile-flooring-larch-20261124.png" },
  { key: "facade", field: "facadeTask", href: "/directions/facade", image: "/images/direction-facade.jpg" },
  { key: "ceiling", field: "ceiling", href: "/directions/ceiling", image: "/images/direction-finishing.jpg" },
  { key: "falseBeams", field: "falseBeams", href: "/directions/false-beams", image: "/images/larch-bar-illustration-20261124.png" },
] as const;

export default async function Home() {
  const { fields, images } = await getPageContent();
  const hero = images["home.heroPhoto"];
  const phone = resolveBusinessPhone(fields["site.phone"]);
  return (
    <main className="site-home">
      <section className="page-shell r4-hero">
        <div className="r4-hero-copy">
          <p className="eyebrow">{fields["home.eyebrow"] ?? defaults["home.eyebrow"]}</p>
          <h1>{fields["home.title"] ?? defaults["home.title"]}</h1>
          <p>{fields["home.intro"] ?? defaults["home.intro"]}</p>
          <div className="home-actions">
            <Link className="button button-light" href="/catalog">Перейти в каталог</Link>
            <Link className="button button-light" href="/request">Рассчитать стоимость</Link>
          </div>
        </div>
        <figure className="r4-hero-image">
          <Image src={hero ?? "/images/hero-warehouse.png"} alt={fields["home.heroAlt"] ?? (hero ? "Фото пиломатериалов" : defaults["home.heroAlt"])}
            fill preload unoptimized={Boolean(hero)} sizes="(max-width: 760px) 100vw, 50vw" />
        </figure>
      </section>
      <HomeFamilyPicker pickerTitle={fields["home.pickerTitle"] ?? defaults["home.pickerTitle"]}
        pickerIntro={fields["home.pickerIntro"] ?? defaults["home.pickerIntro"]}
        catalogTitle={fields["home.catalogTitle"] ?? defaults["home.catalogTitle"]} familyImages={selectCatalogFamilyImages(images)} phone={resolveBusinessPhone(fields["site.phone"])}
        oilPhoto={images["catalog.oilCard.photo"]} brushPhoto={images["catalog.brushCard.photo"]}>
      <section className="page-shell r4-tasks" aria-labelledby="r4-task-title">
        <h2 id="r4-task-title">{fields["home.tasksTitle"] ?? defaults["home.tasksTitle"]}</h2>
        <Link className="text-link text-link-dark" href="/guides">Как выбрать материал →</Link>
        <ul>{tasks.map(({ key, field, image, href }) => {
          return <li key={key}><Link href={href} className="r4-task">
            <div><h3>{fields[`home.${field}Title`] ?? defaults[`home.${field}Title`]}</h3>
              <p>{fields[`home.${field}Body`] ?? defaults[`home.${field}Body`]}</p>
              <span>Открыть направление →</span></div>
            <figure><Image src={image} alt="" fill sizes="(max-width: 760px) 38vw, 15vw" /></figure>
          </Link></li>;
        })}</ul>
      </section>

      </HomeFamilyPicker>

      <section className="page-shell r4-tasks" aria-labelledby="home-advantages">
        <div className="r4-section-heading"><h2 id="home-advantages">От выбора доски до доставки</h2></div>
        <ul>
          <li><h3>Склад на 41-м км МКАД</h3><p>Можно приехать за материалом. Перед выездом уточните наличие и схему въезда.</p></li>
          <li><h3>Подбор по размеру и сорту</h3><p>В каталоге можно сравнить породы, профили, длины и розничные цены.</p></li>
          <li><h3>Отделка под ваш проект</h3><p>Поможем обсудить шлифование, брашировку, покрытие и оттенок для выбранной доски.</p></li>
        </ul>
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
            <strong>Итог согласуется по выбранному материалу</strong>
          </figcaption>
        </figure>
      </section>

      <section className="page-shell r4-tasks" aria-labelledby="home-delivery">
        <h2 id="home-delivery">Доставка или самовывоз</h2>
        <p>Введите адрес, чтобы получить предварительную стоимость доставки со склада. Подъезд, машину и разгрузку уточнит менеджер.</p>
        <Link className="button button-outline" href="/delivery#delivery-calculation">Открыть калькулятор доставки</Link>
      </section>

      <section className="editorial-contact">
        <div className="page-shell editorial-contact-inner">
          <div><p className="eyebrow eyebrow-light">Есть проект?</p><h2>Соберём запрос<br /><em>по параметрам.</em></h2></div>
          <div className="editorial-contact-copy">
            <p>Опишите материал, размеры, длину партии, отделку и доставку — насколько знаете. Менеджер уточнит, что нужно проверить.</p>
            <Link className="button button-light" href="/request">Рассчитать стоимость</Link>
          </div>
        </div>
      </section>
      <section className="page-shell r4-tasks" aria-labelledby="home-contact">
        <h2 id="home-contact">Контакты и склад</h2>
        <p>Рынок на 41-м км МКАД. Уточните время работы и въезд перед поездкой.</p>
        <div className="home-actions">
          <a className="button button-dark" href={phone.href}>{phone.label}</a>
          <Link className="button button-outline" href="/contacts">Карта и контакты</Link>
        </div>
      </section>
    </main>
  );
}
