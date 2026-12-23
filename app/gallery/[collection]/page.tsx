import PhotoGrid from "../PhotoGrid";
import Link from "next/link";
import {notFound} from "next/navigation";
import {Breadcrumbs} from "../../breadcrumbs";
import {collections} from "../collections";
import styles from "../gallery.module.css";
type Props={params:Promise<{collection:string}>};
async function get(p:Props){const {collection}=await p.params;return (await collections()).find(g=>g.slug===collection)??notFound()}
export async function generateMetadata(p:Props){const g=await get(p);return {title:g.seoTitle,description:g.seoDescription,alternates:{canonical:"https://list.complexmedia.ru/gallery/"+g.slug}}}
export default async function Collection(p:Props){const g=await get(p); return <main className={styles.gallery}><Breadcrumbs items={[{label:"Галерея",href:"/gallery"},{label:g.title}]}/><h1>{g.title}</h1><p>{g.text}</p><PhotoGrid title={g.title} photos={g.photos}/><Link href="/request">Подобрать материал для своего проекта ↗</Link></main>}
