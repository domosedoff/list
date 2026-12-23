import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Breadcrumbs } from "./breadcrumbs";
import { ContactFeedback } from "./contacts/contact-controls";
import type { contactConfiguration } from "./contacts/contact-version";
import type { resolveBusinessPhone } from "../lib/business-phone";
import styles from "./material-landing.module.css";

type MaterialCard = { title: string; text: string };
type MaterialLandingProps = {
  title: string;
  eyebrow: string;
  intro: string;
  crumb?: string;
  hero: { src: string; alt: string; caption?: string; position?: string };
  highlights: readonly MaterialCard[];
  price: { label: string; intro?: string; content: ReactNode };
  contact: {
    category: "deck" | "false-beams";
    title: string;
    intro: string;
    config: ReturnType<typeof contactConfiguration>;
    phone: ReturnType<typeof resolveBusinessPhone>;
  };
  related?: readonly { href: string; label: string }[];
  children?: ReactNode;
};

export function MaterialCards({ items }: { items: readonly MaterialCard[] }) {
  return <div className={styles.cards}>
    {items.map(({ title, text }, index) => (
      <article key={title} className={styles.card}>
        <span className={styles.cardNumber} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
        <h3>{title}</h3>
        <p>{text}</p>
      </article>
    ))}
  </div>;
}

export function MaterialSection({ id, eyebrow, title, intro, children }: {
  id: string; eyebrow: string; title: string; intro?: string; children: ReactNode;
}) {
  return <section id={id} className={styles.section} aria-labelledby={`${id}-title`}>
    <div className={styles.sectionHeading}>
      <div>
        <p className={styles.kicker}>{eyebrow}</p>
        <h2 id={`${id}-title`}>{title}</h2>
      </div>
      {intro && <p className={styles.sectionIntro}>{intro}</p>}
    </div>
    {children}
  </section>;
}

function MaterialFeedbackPreview({ category, phone }: Pick<MaterialLandingProps["contact"], "category" | "phone">) {
  const isDeck = category === "deck";
  // No form owner, names, action or client handlers: the preview cannot collect or submit a request.
  return <div className="request-form contacts-feedback" role="form" aria-labelledby="material-contact-title" aria-describedby="material-contact-note">
    <p className={styles.previewNote} id="material-contact-note">Форма пока не принимает заявки. За расчётом можно обратиться по телефону.</p>
    <fieldset disabled aria-label="Поля заявки на расчёт">
      <div className="form-row">
        <label>Имя<input type="text" autoComplete="off" /></label>
        <label>Телефон<input type="tel" autoComplete="off" /></label>
      </div>
      <label>Направление<select defaultValue={category}>
        <option value={category}>{isDeck ? "Терраса" : "Фальшбалки"}</option>
      </select></label>
      <label>{isDeck ? "Площадь террасы, м²" : "Размеры и количество балок"}
        <input type="text" autoComplete="off" placeholder={isDeck ? "Например, 25 м²" : "Длина, сечение и количество"} />
      </label>
      <label>Комментарий<textarea rows={3} autoComplete="off" /></label>
      <button type="button" className={`button ${styles.previewSubmit}`} disabled>Отправить заявку</button>
    </fieldset>
    <a className="button button-dark" href={phone.href}>Позвонить: {phone.label}</a>
  </div>;
}

export function MaterialLanding({ title, eyebrow, intro, crumb, hero, highlights, price, contact, related, children }: MaterialLandingProps) {
  return <main className={styles.shell}>
    <div id="top" className={styles.breadcrumbs}><Breadcrumbs items={[{ label: crumb ?? title }]} /></div>
    <section className={styles.hero} aria-labelledby="material-title">
      <div className={styles.heroCopy}>
        <p className={styles.kicker}>{eyebrow}</p>
        <h1 id="material-title">{title}</h1>
        <p className={styles.heroIntro}>{intro}</p>
        <div className={styles.actions}>
          <a className="button button-dark" href="#contact">Рассчитать стоимость</a>
          <a className="button button-outline" href="#price">Перейти к прайсу <span aria-hidden="true">↓</span></a>
        </div>
      </div>
      <figure className={styles.heroFigure}>
        <Image src={hero.src} alt={hero.alt} fill preload sizes="(max-width: 820px) 100vw, 58vw"
          style={{ objectPosition: hero.position }} />
        {hero.caption && <figcaption>{hero.caption}</figcaption>}
      </figure>
    </section>
    <ul className={styles.highlights} aria-label="Особенности">
      {highlights.map(({ title, text }) => <li key={title}><strong>{title}</strong><span>{text}</span></li>)}
    </ul>

    <section className={styles.priceSection} aria-labelledby="material-price-title">
      <h2 id="material-price-title">Прайс</h2>
      <details id="price" className={styles.disclosure}>
        <summary><strong>{price.label}</strong><span className={styles.disclosureIcon} aria-hidden="true" /></summary>
        <div className={styles.priceBody}>
          {price.intro && <p className={styles.priceIntro}>{price.intro}</p>}
          {price.content}
        </div>
      </details>
    </section>

    {children}

    <section id="contact" className={styles.contact} aria-labelledby="material-contact-title">
      <div className={styles.contactCopy}>
        <p className={styles.kicker}>Обратная связь</p>
        <h2 id="material-contact-title">{contact.title}</h2>
        <p className={styles.sectionIntro}>{contact.intro}</p>
        {contact.config && <a className={styles.directPhone} href={contact.phone.href}>{contact.phone.label}</a>}
      </div>
      <div className={styles.contactForm}>
        {contact.config ? (
          <ContactFeedback config={contact.config} phone={contact.phone} category={contact.category} />
        ) : (
          <MaterialFeedbackPreview category={contact.category} phone={contact.phone} />
        )}
      </div>
    </section>

    {related?.length ? <nav className={styles.related} aria-label="Ещё по теме">
      <strong>Ещё по теме</strong>
      {related.map(({ href, label }) => <Link key={href} href={href}>{label} <span aria-hidden="true">↗</span></Link>)}
    </nav> : null}
  </main>;
}
