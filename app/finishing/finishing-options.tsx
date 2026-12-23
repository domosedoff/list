import Image from "next/image";
import styles from "./finishing-options.module.css";

const options = [
  {
    title: "Шлифовка",
    image: "/images/finishing-options/finishing-sanding.webp",
    description: "Подготовка поверхности перед нанесением покрытия.",
    detail: "Укажите профиль и стороны доски, которые нужно обработать.",
  },
  {
    title: "Масло и цвет",
    image: "/images/finishing-options/finishing-oil.webp",
    description: "Подбор покрытия и оттенка по образцу древесины.",
    detail: "Выберите оттенок в палитре и приложите образец, если он есть.",
  },
  {
    title: "Брашировка",
    image: "/images/finishing-options/finishing-brushing.webp",
    description: "Обработка для более выраженного рисунка волокон.",
    detail: "Возможность брашировки подтвердим для выбранной породы и профиля.",
  },
] as const;

export function FinishingOptions() {
  return (
    <section className="page-shell section-space" id="finish-options" aria-labelledby="finish-options-title">
      <div className="section-heading">
        <div><p className="eyebrow">Поверхность</p><h2 id="finish-options-title">Варианты отделки</h2></div>
        <p className="section-intro">Выберите, что хотите обсудить для вашей доски. Стоимость и возможность обработки зависят от материала.</p>
      </div>
      <div className={styles.grid}>
        {options.map((option) => (
          <article className={styles.card} key={option.title}>
            <figure className={styles.figure}>
              <Image src={option.image} alt={`Иллюстрация: ${option.title.toLowerCase()}`} width={1100} height={825} sizes="(max-width: 760px) 100vw, 33vw" />
              <figcaption>ИИ-иллюстрация обработки</figcaption>
            </figure>
            <div className={styles.body}>
              <h3>{option.title}</h3>
              <p>{option.description}</p>
              <details><summary>Что уточнить</summary><p>{option.detail}</p></details>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
