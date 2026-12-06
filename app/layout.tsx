import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { businessPhone } from "../lib/business-phone";
import { CookieNotice, SiteHeader } from "./site-interactions";
import "../styles.css";

export const metadata: Metadata = {
  title: "Лиственница — склад 41-й км",
  description:
    "Пиломатериалы и отделка из лиственницы. Подбор точной длины и наличия по партии на складе 41-й км.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <body>
        <div className="preview-notice" role="status"><span className="preview-dot" aria-hidden="true"></span>Цены показываются только при точной публикации платформы · остатки браузеру не передаются · заявки отключены</div>
        <SiteHeader />
        {children}
        <footer className="site-footer">
          <Link className="brand brand-footer" href="/" aria-label="Лиственница — на главную"><Image className="brand-logo" src="/images/tonles-logo-slogan-dark.png" alt="" width={2560} height={863} unoptimized /></Link>
          <nav aria-label="Навигация в подвале"><Link href="/catalog">Каталог</Link><Link href="/finishing">Отделка</Link><Link href="/delivery">Доставка</Link><Link href="/contacts">Контакты</Link><Link href="/privacy">Данные и cookie</Link></nav>
          <a className="business-phone footer-phone" href={businessPhone.href}>{businessPhone.label}</a><span>Склад · 41-й км</span><span>© 2026 Лиственница</span>
        </footer>
        <CookieNotice />
      </body>
    </html>
  );
}
