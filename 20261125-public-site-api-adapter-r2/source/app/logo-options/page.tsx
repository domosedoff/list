import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Новые варианты логотипа — Лиственница",
  description: "Пять новых SVG-концепций с листьями, хвоей и деревьями для сайта «Лиственница».",
};

const options = [
  { number: "01", title: "Лист", file: "/images/logo-option-06-leaf.svg", description: "Плавный лист с прожилками — простой природный символ рядом с выразительным названием." },
  { number: "02", title: "Пучок хвои", file: "/images/logo-option-07-needles.svg", description: "Ветка с тонкими иголками и шишками отсылает именно к лиственнице." },
  { number: "03", title: "Одно дерево", file: "/images/logo-option-08-tree.svg", description: "Лаконичный силуэт дерева с широкой кроной и открытым пространством вокруг." },
  { number: "04", title: "Лиственничная роща", file: "/images/logo-option-09-grove.svg", description: "Два дерева в круглом знаке — более фирменная эмблема для упаковки и документов." },
  { number: "05", title: "Дерево и монограмма", file: "/images/logo-option-10-tree-mark.svg", description: "Ствол и ветви образуют букву «Л»; знак хорошо читается и отдельно от названия." },
];

export default function LogoOptionsPage() {
  return (
    <main className="logo-options-page page-shell section-space">
      <Link className="text-link text-link-dark logo-options-back" href="/">← На главную</Link>
      <p className="eyebrow"><span className="eyebrow-mark" aria-hidden="true" /> Айдентика · локальный просмотр</p>
      <h1>Листья, хвоя<br />и <em>деревья.</em></h1>
      <p className="logo-options-lede">Новая подборка по вашему направлению: отдельный лист, ветка с пучками хвои и три разных знака с деревом. Текущий логотип в шапке пока не менял — выберите понравившийся знак.</p>

      <section className="logo-current" aria-labelledby="logo-current-title">
        <div><span className="logo-option-kicker">Сейчас в макете</span><h2 id="logo-current-title">Текущий знак</h2></div>
        <Image src="/images/logo-on-light.svg" alt="Текущий логотип «Лиственница» с символом годичных колец" width={300} height={64} unoptimized />
      </section>

      <section className="logo-option-grid" aria-label="Новая подборка: пять вариантов логотипа с листьями и деревьями">
        {options.map((option) => (
          <article className="logo-option-card" key={option.number}>
            <div className="logo-option-art"><Image src={option.file} alt={`Вариант логотипа: ${option.title}`} width={560} height={124} unoptimized /></div>
            <div className="logo-option-copy">
              <span className="logo-option-kicker">Вариант {option.number}</span>
              <h2>{option.title}</h2>
              <p>{option.description}</p>
            </div>
          </article>
        ))}
      </section>
      <p className="logo-options-note">Предыдущая подборка убрана из страницы выбора. Эти пять концепций — новые SVG-варианты; они пока не являются утверждённым фирменным стилем и не заменяют текущий логотип сайта.</p>
    </main>
  );
}
