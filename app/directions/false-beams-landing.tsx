import Link from "next/link";
import { MaterialCards, MaterialLanding, MaterialSection } from "../material-landing";
import { contactConfiguration } from "../contacts/contact-version";
import { resolveBusinessPhone } from "../../lib/business-phone";
import { getPageContent } from "../../lib/site-content";
import { falseBeamProfiles } from "../../lib/false-beam-profiles.mjs";
import styles from "../material-landing.module.css";

export const falseBeamsCopy = {
  title: "Деревянные фальшбалки на заказ",
  eyebrow: "Декоративная отделка · по эскизу",
  intro: "Изготавливаем фальшбалки по вашим размерам. Ими можно оформить потолок, выделить зону или закрыть существующий элемент. Декоративная фальшбалка не заменяет несущую балку.",
} as const;

const highlights = [
  { title: "По вашим размерам", text: "Сечение, длину и количество согласуем по эскизу." },
  { title: "Фактура под интерьер", text: "Обсудим степень обработки и подберём оттенок по образцу." },
  { title: "Расчёт до заказа", text: "Подтвердим возможность изготовления, стоимость и срок после проверки параметров." },
] as const;

const applications = [
  { title: "Оформить потолок", text: "Ряд балок задаёт направление и ритм. Отметьте на плане стены, светильники и места стыков." },
  { title: "Выделить зону", text: "Фальшбалки помогают визуально отделить, например, обеденную зону. Приложите фото помещения или план." },
  { title: "Закрыть существующий элемент", text: "Укажите его габариты и какие стороны останутся видимыми. Подходящую форму согласуем по эскизу." },
] as const;

const details = [
  { title: "Габариты и количество", text: "Длина, ширина, высота и число балок. Если размеры отличаются, перечислите их отдельно." },
  { title: "Фактура и оттенок", text: "Гладкая поверхность или выраженный рисунок древесины. Если есть пример оттенка, укажите это в запросе." },
  { title: "Места примыканий", text: "Отметьте видимые стороны, концы балок и места примыкания к стенам или потолку." },
] as const;

export default async function FalseBeamsLanding() {
  const { fields } = await getPageContent();
  const phone = resolveBusinessPhone(fields["site.phone"]);
  const config = contactConfiguration();
  return (
    <MaterialLanding
      {...falseBeamsCopy}
      crumb="Фальшбалки"
      hero={{
        src: "/images/false-beams-interior.webp",
        alt: "Деревянные фальшбалки на светлом потолке гостиной",
        caption: "Визуализация интерьера, не фото выполненного объекта",
        position: "center 25%",
      }}
      highlights={highlights}
      price={{
        label: "Стоимость изготовления",
        intro: "Фальшбалки рассчитываем индивидуально. Цена зависит от габаритов, количества, формы и выбранной отделки. Итоговую стоимость и срок подтверждаем после проверки эскиза.",
        content: <Link className="text-link text-link-dark" href="#contact">Запросить расчёт по эскизу →</Link>,
      }}
      contact={{
        category: "false-beams",
        title: "Рассчитать фальшбалки под ваш проект",
        intro: config
          ? "Укажите размеры и количество. Если есть эскиз или фото, напишите об этом в комментарии: менеджер уточнит, как их передать."
          : "Перед звонком подготовьте размеры и количество. Если есть эскиз или фото, менеджер подскажет, куда их прислать.",
        config,
        phone,
      }}
      related={[
        { href: "/finishing", label: "Варианты отделки дерева" },
        { href: "/contacts", label: "Контакты и точка выдачи" },
      ]}
    >
      <MaterialSection id="profiles" eyebrow="Форма сечения" title="Г-, П- и О-образные фальшбалки"
        intro="Выберите форму и укажите размеры в запросе. Сечение и возможность изготовления согласуем по эскизу.">
        <div className={styles.cards}>
          {falseBeamProfiles.map(profile => <article className={styles.card} key={profile.id}>
            <svg className={styles.profileDiagram} viewBox="0 0 120 90" aria-hidden="true">
              <path d={profile.path} fill="none" stroke="currentColor" strokeWidth="10" strokeLinejoin="round" strokeLinecap="square" />
            </svg>
            <h3>{profile.title}</h3><p>{profile.description}</p>
          </article>)}
        </div>
      </MaterialSection>
      <MaterialSection id="applications" eyebrow="01 / В интерьере" title="Где используют фальшбалки">
        <MaterialCards items={applications} />
      </MaterialSection>
      <MaterialSection
        id="measurements"
        eyebrow="02 / До расчёта"
        title="Что подготовить для расчёта"
        intro="Достаточно эскиза от руки или фото с размерами: по ним проще понять задачу и обсудить отделку."
      >
        <MaterialCards items={details} />
      </MaterialSection>
    </MaterialLanding>
  );
}
