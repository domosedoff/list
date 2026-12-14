"use client";
import { useState } from "react";
import styles from "./terrace.module.css";

const notes={"Натуральный":"светлая древесина и хорошо заметный рисунок","Тик":"тёплый янтарно-коричневый оттенок","Графит":"сдержанный тёмный тон с заметными волокнами"};

export default function Terrace() {
  const [shade, setShade] = useState<keyof typeof notes>("Натуральный");
  return (
<main className={styles.shell}>
<nav id="top" className={styles.crumb} aria-label="Хлебные крошки">
<a href="/">Главная</a> / <span aria-current="page">Терраса</span>
</nav>
<section className={styles.hero}>
<img src="/images/terrace/hero.jpg" alt="Визуализация террасы из лиственницы у загородного дома" />
<div className={styles.heroCopy}>
<p className={styles.eyebrow}>Материалы для улицы</p>
<h1>Терраса из<br />лиственницы</h1>
<p>Выберите профиль террасной доски и отделку, которые подойдут вашему проекту.</p>
<a className={styles.btn} href="#profiles">Подобрать доску <span className={styles.icon}>↓</span>
</a>
<a className={styles.btn + " " + styles.ghost} href="/request?category=deck">Рассчитать стоимость</a>
</div>
<span className={styles.tag}>Визуализация</span>
</section>
<div className={styles.quick}>
<div>
<strong>Два профиля</strong>
<span>Гладкая и вельвет</span>
</div>
<div>
<strong>
<a href="#colors">Оттенок на дереве</a>
</strong>
<span>Более 50 оттенков</span>
</div>
<div>
<strong>Самовывоз и доставка</strong>
<span>Рынок, 41-й км МКАД</span>
</div>
</div>
<section className={styles.section} id="profiles">
<div className={styles.sectionIntro}>
<div>
<p className={styles.eyebrow}>01 / Фактура</p>
<h2>Гладкая или вельвет?</h2>
</div>
<p>Сначала выберите поверхность. Длину, сорт и актуальную цену можно посмотреть в каталоге. В карточке можно ввести площадь и рассчитать количество досок.</p>
</div>
<div className={styles.profiles}>
<article className={styles.profile}>
<span className={styles.num}>Профиль 01</span>
<h3>Гладкая</h3>
<p>Ровная поверхность, на которой хорошо виден рисунок древесины.</p>
<a href="/catalog?task=terrace">Посмотреть в каталоге ↗</a>
</article>
<article className={styles.profile}>
<span className={styles.num}>Профиль 02</span>
<h3>Вельвет</h3>
<p>Продольные бороздки дают заметный рельеф. Для зоны у воды уточните свойства покрытия.</p>
<a href="/catalog?task=terrace">Посмотреть в каталоге ↗</a>
</article>
</div>
</section>
<section className={styles.section} id="colors">
<div className={styles.sectionIntro}>
<div>
<p className={styles.eyebrow}>02 / Отделка</p>
<h2>Оттенок на доске</h2>
</div>
<p>В палитре больше 50 оттенков. Ниже три примера, а не вся палитра. Окончательный цвет лучше сверить на реальном образце.</p>
</div>
<div className={styles.shades}>
<article className={styles.shade} data-color="Натуральный">
<div className={styles.shadePhoto} role="img" aria-label="Визуализация натурального оттенка лиственницы">
</div>
<button aria-pressed={shade === "Натуральный"} type="button" onClick={() => setShade("Натуральный")}>Натуральный</button>
</article>
<article className={styles.shade} data-color="Тик">
<div className={styles.shadePhoto} role="img" aria-label="Визуализация тёплого оттенка тик">
</div>
<button aria-pressed={shade === "Тик"} type="button" onClick={() => setShade("Тик")}>Тик</button>
</article>
<article className={styles.shade} data-color="Графит">
<div className={styles.shadePhoto} role="img" aria-label="Визуализация тёмного оттенка графит">
</div>
<button aria-pressed={shade === "Графит"} type="button" onClick={() => setShade("Графит")}>Графит</button>
</article>
</div>
<p className={styles.caption} id="shade-note" aria-live="polite">{shade} · {notes[shade]}. Цвета на экране — визуализации, не выкрасы.</p>
<p>
<a href="/request?category=samples">Запросить образцы →</a>
</p>
</section>
<footer className={styles.footer}>
<strong>ТОНЛЕС · Москва, 41-й км МКАД</strong>
<span>Изображения террасы и оттенков — визуализации.</span>
</footer>
</main>
  );
}
