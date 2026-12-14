import Link from "next/link";
import styles from "./breadcrumbs.module.css";

type Crumb = { label: string; href?: string; onClick?: () => void };

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return <nav className={styles.trail} aria-label="Хлебные крошки">
    <ol>
      <li><Link href="/">Главная</Link></li>
      {items.map((item, index) => <li key={index}>
        <span className={styles.divider} aria-hidden="true">/</span>
        {index === items.length - 1 ? <span aria-current="page">{item.label}</span>
          : item.href ? <Link href={item.href} onClick={item.onClick}>{item.label}</Link>
          : item.onClick ? <button type="button" onClick={item.onClick}>{item.label}</button>
          : <span>{item.label}</span>}
      </li>)}
    </ol>
  </nav>;
}
