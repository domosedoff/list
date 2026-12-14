import { Breadcrumbs } from "../../breadcrumbs";
import Link from "next/link";
import { notFound } from "next/navigation";
import { gnaturePalette, toneCode, tones } from "../colors";
import { ToneSample } from "../tone-sample";

export async function generateMetadata({params}: {params: Promise<{tone: string}>}) {
  const {tone} = await params;
  return {title: tones.find(([slug]) => slug === tone)?.[1] ?? "Оттенки"};
}

export default async function TonePage({params}: {params: Promise<{tone: string}>}) {
  const {tone} = await params;
  const index = tones.findIndex(([slug]) => slug === tone);
  if (index < 0) notFound();
  const swatch = tones[index];
  const [code, name] = swatch;
  return <main className="page-shell section-space">
    <Breadcrumbs items={[{ label: "Отделка", href: "/finishing#palette" }, { label: name }]} />
    <div className="section-heading"><div><p className="eyebrow">Отделка древесины</p><h1>{name}</h1></div><p className="section-intro">Gnature · {toneCode(code)}. <a href={gnaturePalette} target="_blank" rel="noopener noreferrer">Фото выкрасов у производителя</a>.</p></div>
    <figure style={{maxWidth:"36rem",margin:"0 0 1.5rem"}}>
      <ToneSample tone={swatch} hero />
      <figcaption>Фото выкраса предоставлено Gnature. Это образец оттенка, а не фото выбранного артикула. На дереве цвет зависит от породы, партии и освещения; перед заказом согласуйте физический образец.</figcaption>
    </figure>
    <Link className="button button-dark" href="/finishing#estimate">Прикинуть стоимость</Link>
  </main>;
}
