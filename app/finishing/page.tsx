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
    pattern: "smooth",
  },
  {
    title: "Масло и цвет",
    description: "Покрытие меняет восприятие оттенка и рисунка древесины. Итог лучше согласовать по образцу.",
    detail: "Подготовьте образец желаемого оттенка. Состав и возможность его применения подтвердит менеджер.",
    pattern: "oil",
  },
  {
    title: "Брашировка",
    description: "Обработка для более выраженной текстуры древесины вдоль волокон.",
    detail: "Уточните желаемую фактуру и профиль. Возможность обработки зависит от выбранного материала.",
    pattern: "brush",
  },
] as const;

function SurfaceDiagram({ pattern }: { pattern: typeof finishes[number]["pattern"] }) {
  const lines = pattern === "smooth"
    ? ["M14 28 C80 25 150 30 266 26", "M14 49 C92 46 170 52 266 48", "M14 71 C100 67 174 74 266 69", "M14 94 C95 91 171 97 266 92"]
    : pattern === "oil"
      ? ["M14 25 C55 14 72 37 108 27 S180 15 214 25 S248 30 266 23", "M14 47 C54 36 79 59 116 47 S181 34 217 47 S249 52 266 44", "M14 73 C56 61 86 82 122 70 S190 61 225 72 S251 76 266 70", "M14 98 C58 87 93 105 130 95 S193 86 228 96 S250 102 266 94"]
      : ["M14 24 C62 10 78 38 117 23 S179 12 217 24 S246 31 266 20", "M14 35 C55 21 79 47 119 33 S180 25 221 35 S248 42 266 32", "M14 51 C55 36 82 63 124 48 S183 41 223 51 S251 57 266 47", "M14 66 C54 52 83 78 128 64 S186 55 226 66 S252 73 266 62", "M14 82 C57 67 87 94 130 80 S190 71 228 82 S254 89 266 78", "M14 99 C57 84 91 109 134 96 S192 88 230 98 S254 105 266 94"];

  return (
    <svg className={styles.diagram} viewBox="0 0 280 120" aria-hidden="true">
      <rect x="4" y="4" width="272" height="112" rx="3" />
      {lines.map((line) => <path key={line} d={line} />)}
    </svg>
  );
}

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
              <div className={styles.diagramPanel}>
                <SurfaceDiagram pattern={finish.pattern} />
                <span>Схема поверхности</span>
              </div>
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

