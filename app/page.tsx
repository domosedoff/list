import Link from "next/link";
import catalogData from "./catalog/catalog-products.json";
import { buildCatalogNavigation, sourceMaterialOptions } from "./catalog/catalog-taxonomy";

const sourceProducts = catalogData.products;
const navigation = buildCatalogNavigation(sourceProducts);
const materialOptions = sourceMaterialOptions(sourceProducts);
const profileOptions = navigation
  .filter((family) => family.kind === "timber")
  .flatMap((family) => family.profiles)
  .sort((left, right) => left.category.localeCompare(right.category, "ru", { numeric: true }));

function catalogHrefForCategories(categories: string[]) {
  const params = new URLSearchParams();
  for (const category of categories) params.append("category", category);
  return "/catalog?" + params.toString();
}

const categoryDirections = [
  {
    title: "Терраса",
    categories: ["Террасная доска", "Палубная доска"],
    href: catalogHrefForCategories(["Террасная доска", "Палубная доска"]),
  },
  {
    title: "Пол внутри",
    categories: ["Паркет", "Пол"],
    href: catalogHrefForCategories(["Паркет", "Пол"]),
  },
];

export default function Home() {
  return (
    <main className="site-home">
      <section className="catalog-home-hero page-shell">
        <div className="catalog-home-copy">
          <p className="eyebrow"><span className="eyebrow-mark" aria-hidden="true" />Лиственница · склад 41-й км</p>
          <h1>Материал<br /><em>по точному варианту.</em></h1>
          <p className="editorial-lede">На сайте показываются только опубликованные платформой варианты и розничные цены. Остатки посетителям не раскрываются.</p>
          <div className="editorial-actions">
            <Link className="button button-dark" href="/catalog">Открыть каталог</Link>
            <Link className="text-link text-link-dark" href="/request">Связаться с менеджером</Link>
          </div>
          <p className="editorial-caveat"><span aria-hidden="true">◆</span> Цена и точные характеристики относятся к опубликованной позиции с исходным SKU.</p>
        </div>

        <form className="catalog-start-form" action="/catalog" method="get" aria-label="Быстрый выбор материала">
          <p className="eyebrow">Быстрый выбор</p>
          <label>
            <span>Порода</span>
            <select name="species" defaultValue="">
              <option value="">Все породы</option>
              {materialOptions.map((species) => <option key={species} value={species}>{species}</option>)}
            </select>
          </label>
          <label>
            <span>Профиль / тип</span>
            <select name="profile" defaultValue="">
              <option value="">Все профили и типы</option>
              {profileOptions.map((profile) => <option key={profile.key} value={profile.key}>{profile.category}</option>)}
            </select>
          </label>
          <button className="button button-accent" type="submit">Показать варианты</button>
          <small>Вариант и цена отображаются, только если они опубликованы платформой.</small>
        </form>

        <div className="catalog-home-footer" aria-label="Правила каталога">
          <span>ТОЧНЫЙ SKU</span><span>ОПУБЛИКОВАННАЯ ЦЕНА</span><span>ОСТАТКИ НЕ ПОКАЗЫВАЮТСЯ</span>
        </div>
      </section>

      <section className="process-strip" aria-label="Как пользоваться каталогом">
        <div className="page-shell process-strip-inner">
          <div className="process-strip-heading"><p className="eyebrow">Каталог</p><p>От выбора семейства к точной позиции</p></div>
          <ol className="process-strip-list">
            <li><span>01</span><div><strong>Семейство</strong><small>категория из источника</small></div></li>
            <li><span>02</span><div><strong>Профиль / тип</strong><small>только точное название</small></div></li>
            <li><span>03</span><div><strong>Размер и длина</strong><small>сохраняют исходный SKU</small></div></li>
            <li><span>04</span><div><strong>Цена</strong><small>только свежая публикация</small></div></li>
          </ol>
        </div>
      </section>

      <section className="direction-editorial" aria-labelledby="category-directions-title">
        <div className="page-shell direction-editorial-inner">
          <div className="direction-editorial-heading">
            <div>
              <p className="eyebrow">Переход по категориям</p>
              <h2 id="category-directions-title">Начните<br /><em>с раздела.</em></h2>
            </div>
            <p>Ссылки открывают только указанные категории каталога.</p>
          </div>
          <div className="category-direction-grid">
            {categoryDirections.map((direction) => (
              <Link className="category-direction-card" href={direction.href} key={direction.title}>
                <span className="category-direction-kicker">Категории</span>
                <h3>{direction.title}</h3>
                <p>{direction.categories.join(" · ")}</p>
                <span className="material-card-link">Открыть раздел</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="editorial-contact">
        <div className="page-shell editorial-contact-inner">
          <div><p className="eyebrow eyebrow-light">Нужна помощь?</p><h2>Уточним точный<br /><em>вариант.</em></h2></div>
          <div className="editorial-contact-copy">
            <p>Если нужной позиции нет в опубликованном каталоге, можно подготовить вопрос менеджеру.</p>
            <Link className="button button-light" href="/request">Открыть форму</Link>
            <small>Форма в этой версии не отправляет данные в CRM.</small>
          </div>
        </div>
      </section>
    </main>
  );
}
