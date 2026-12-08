import Link from "next/link";
import { notFound } from "next/navigation";
import { tones, toneBackground } from "../colors";

export async function generateMetadata({params}: {params: Promise<{tone: string}>}) {
  const {tone} = await params;
  return {title: tones.find(([slug]) => slug === tone)?.[1] ?? "Оттенки"};
}

export default async function TonePage({params}: {params: Promise<{tone: string}>}) {
  const {tone} = await params;
  const index = tones.findIndex(([slug]) => slug === tone);
  if (index < 0) notFound();
  const [, name, description] = tones[index];
  return <main className="page-shell section-space">
    <Link href="/finishing#palette">← Все оттенки</Link>
    <div className="section-heading"><div><p className="eyebrow">Отделка древесины</p><h1>{name}</h1></div><p className="section-intro">{description}</p></div>
    <figure style={{maxWidth:"36rem",margin:"0 0 1.5rem"}}>
      <div role="img" aria-label={"Визуализация оттенка «" + name + "»"} style={toneBackground(index)} />
      <figcaption>Визуализация оттенка. На дереве цвет зависит от породы, партии и освещения; перед заказом согласуйте физический образец.</figcaption>
    </figure>
    <Link className="button button-dark" href="/finishing#estimate">Прикинуть стоимость</Link>
  </main>;
}
