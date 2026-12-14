import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { resolveBusinessPhone } from "../lib/business-phone";
import { getPageContent } from "../lib/site-content";
import defaults from "../lib/site-content-defaults.json";
import { CookieNotice, SiteHeader } from "./site-interactions";
import "../styles.css";

// The shared header and footer must read published CMS values on every page.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { fields } = await getPageContent();
  return { title: fields["seo.homeTitle"] ?? defaults["seo.homeTitle"],
    description: fields["seo.homeDescription"] ?? defaults["seo.homeDescription"] };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const {fields, images} = await getPageContent();
  const galleryVisible = Object.keys(images).some(key => /^gallery\.(terraces|woodFinishing)\.photo[1-4]$/.test(key));
  const businessPhone = resolveBusinessPhone(fields["site.phone"]);
  return (
    <html lang="ru">
      <body>
        <div className="preview-notice" role="status"><span className="preview-dot" aria-hidden="true"></span>Цены показываются только при точной публикации платформы · остатки браузеру не передаются · заявки отключены</div>
        <SiteHeader galleryVisible={galleryVisible} phone={businessPhone} logo={images["site.headerLogo"]} requestLabel={fields["site.requestButton"]} />
        {children}
        <footer className="site-footer">
          <Link className="brand brand-footer" href="/" aria-label="Лиственница — на главную"><Image className="brand-logo" src={images["site.footerLogo"] ?? "/images/tonles-logo-slogan-dark.png"} alt="" width={2560} height={863} unoptimized /></Link>
          <nav aria-label="Навигация в подвале"><Link href="/catalog">Каталог</Link><Link href="/finishing">Отделка</Link>{galleryVisible && <Link href="/gallery">Галерея</Link>}<Link href="/delivery">Доставка</Link><Link href="/contacts">Контакты</Link><Link href="/privacy">Данные и cookie</Link></nav>
          <a className="business-phone footer-phone" href={businessPhone.href}>{businessPhone.label}</a><span>{fields["site.footerText"] ?? defaults["site.footerText"]}</span><span>© 2026 Лиственница</span>
        </footer>
        <CookieNotice />
      </body>
    </html>
  );
}
