import Link from "next/link";
import type { Metadata } from "next";
import { getPageContent } from "../../lib/site-content";
import defaults from "../../lib/site-content-defaults.json";
import Image from "next/image";
import { resolveBusinessPhone } from "../../lib/business-phone";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { fields } = await getPageContent();
  return { title: fields["seo.contactsTitle"] ?? defaults["seo.contactsTitle"],
    description: fields["seo.contactsDescription"] ?? defaults["seo.contactsDescription"] };
}

export default async function ContactsPage() {
  const { fields, images } = await getPageContent();
  const businessPhone = resolveBusinessPhone(fields["site.phone"]);
  return (
    <main>
      <section className="contacts-page page-shell section-space">
        <div className="contacts-heading"><p className="eyebrow">{fields["contacts.eyebrow"] ?? defaults["contacts.eyebrow"]}</p><h1>{fields["contacts.title"] ?? <>Склад<br /><em>41-й км.</em></>}</h1><p>{fields["contacts.intro"] ?? "Перед поездкой уточните у менеджера точный адрес, маршрут и наличие нужной партии."}</p><a className="button button-dark" href={businessPhone.href}>{businessPhone.label}</a></div>
        <div className="contacts-card"><span className="contacts-mark" aria-hidden="true">Л</span><div><span className="eyebrow">Точка выдачи</span><h2>{fields["contacts.warehouse"] ?? defaults["contacts.warehouse"]}</h2><p>{fields["contacts.visit"] ?? defaults["contacts.visit"]}</p></div>{images["contacts.photo"] && <Image src={images["contacts.photo"]} alt="Фото точки выдачи" width={540} height={300} style={{ maxWidth: "100%", height: "auto" }} unoptimized />}<div className="contacts-rule"></div><p className="contacts-help">Нужны размер, длина или отделка? <Link href="/request">Опишите задачу менеджеру</Link></p></div>
      </section>
    </main>
  );
}
