import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { AreaCalculator } from "./area-calculator";
import styles from "./finishing.module.css";

export const metadata: Metadata = {
  title: "Отделка дерева — Лиственница",
  description: "Шлифовка, масло и цвет, брашировка древесины. Как выбрать обработку и подготовить параметры для расчёта.",
};

const finishes = [
  {
    title: "Шлифовка",
    description: "Подготовка поверхности и выравнивание фактуры перед дальнейшей обработкой.",
    detail: "Уточните профиль, состояние поверхности и какие стороны доски нужно обработать.",
    image: "/images/generated/finishing-sanding.webp",
    alt: "Иллюстрация шлифовки деревянной доски",
  },
  {
    title: "Масло и цвет",
    description: "Покрытие меняет восприятие оттенка и рисунка древесины. Итог лучше согласовать по образцу.",
    detail: "Подготовьте образец желаемого оттенка. Состав и возможность его применения подтвердит менеджер.",
    image: "/images/generated/finishing-oil.webp",
    alt: "Иллюстрация нанесения масла на древесину",
  },
  {
    title: "Брашировка",
    description: "Обработка для более выраженной текстуры древесины вдоль волокон.",
    detail: "Уточните желаемую фактуру и профиль. Возможность обработки зависит от выбранного материала.",
    image: "/images/generated/finishing-brushing.webp",
    alt: "Иллюстрация брашировки деревянной доски",
  },
] as const;

export default function FinishingPage() {
  return (
    <main>
      <section className="inner-hero page-shell finishing-hero">
        <div className="inner-hero-copy">
          <p className="eyebrow">Отделка · цвет · фактура</p>
          <h1>Отделка <em>дерева.</em></h1>
          <p>Выберите желаемую поверхность и подготовьте параметры материала. Оттенок, состав и стоимость обработки согласуем по выбранной доске и образцу.</p>
          <div className={styles.heroActions}>
            <Link className="button button-dark" href="/catalog">Выбрать материал</Link>
            <a className="text-link text-link-dark" href="#finish-options">Варианты отделки</a>
          </div>
        </div>
        <figure className="inner-hero-photo photo-frame">
          <Image src="/images/finishing-oil.png" alt="Иллюстрация нанесения масла на деревянную доску" fill preload sizes="(max-width: 760px) 100vw, 53vw" />
          <figcaption className="photo-index">Иллюстрация отделки</figcaption>
        </figure>
      </section>

      <section className={styles.options + " page-shell section-space"} id="finish-options">
        <div className={styles.sectionIntro}>
          <p className="eyebrow">Поверхность</p>
          <h2>Варианты <em>отделки.</em></h2>
          <p>Обработки можно обсуждать вместе. Возможность каждой зависит от материала и выбранного профиля.</p>
        </div>
        <div className={styles.finishGrid}>
          {finishes.map((finish, index) => (
            <article className={styles.finishCard} key={finish.title}>
              <figure className={styles.cardImage}>
                <div><Image src={finish.image} alt={finish.alt} fill sizes="(max-width: 760px) 100vw, 33vw" /></div>
                <figcaption>ИИ-иллюстрация обработки</figcaption>
              </figure>
              <div className={styles.cardBody}>
                <p className={styles.cardNumber}>0{index + 1}</p>
                <h3>{finish.title}</h3>
                <p>{finish.description}</p>
                <details>
                  <summary>Что уточнить</summary>
                  <p>{finish.detail}</p>
                </details>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.planning + " page-shell section-space"} id="finish-planning">
        <div className={styles.sectionIntro}>
          <p className="eyebrow">Подготовка к расчёту</p>
          <h2>Что понадобится.</h2>
          <p>Эти данные помогут обсудить обработку выбранного материала и её стоимость.</p>
          <ol className={styles.checklist}>
            <li><strong>Материал</strong><span>Профиль, порода, размеры и артикул из каталога.</span></li>
            <li><strong>Объём</strong><span>Площадь поверхности или количество и размеры досок.</span></li>
            <li><strong>Результат</strong><span>Тип обработки, образец оттенка и стороны для отделки.</span></li>
          </ol>
        </div>
        <AreaCalculator />
      </section>

      <section className={styles.priceNote + " page-shell section-space"}>
        <div>
          <p className="eyebrow">Стоимость и сроки</p>
          <h2>Расчёт отделки.</h2>
          <p>Цену материала смотрите в каталоге для выбранного варианта. Стоимость обработки, расход состава и срок нужно уточнить для конкретной партии.</p>
        </div>
        <div className={styles.noteActions}>
          <Link className="button button-dark" href="/request?category=%D0%9E%D1%82%D0%B4%D0%B5%D0%BB%D0%BA%D0%B0">Форма подбора</Link>
          <p>Отправка формы в CRM пока не подключена.</p>
        </div>
      </section>
    </main>
  );
}

