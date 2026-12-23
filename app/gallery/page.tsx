import Link from "next/link";
import {notFound} from "next/navigation";
import {Breadcrumbs} from "../breadcrumbs";
import {collections} from "./collections";
import styles from "./gallery.module.css";
export const metadata={title:"Галерея работ: террасы и отделка дерева | ТОНЛЕС",description:"Фотографии террас, настилов и образцы отделки дерева.",alternates:{canonical:"https://list.complexmedia.ru/gallery"}};
export default async function Gallery(){
 const groups=await collections();
 if(!groups.length) notFound();
 return <main className={styles.gallery}><Breadcrumbs items={[{label:"Галерея"}]}/><h1>Галерея работ</h1><p>Выберите подборку, чтобы рассмотреть детали.</p><div className={styles.grid}>
   {groups.map((g,i)=><Link className={styles.card} key={g.slug} href={"/gallery/"+g.slug}>
    <img src={g.photos[0].src} alt={g.photos[0].caption||g.title} loading={i?"lazy":"eager"}/>
    <h2>{g.title} <span aria-hidden="true">→</span></h2>
    <p>{g.text}</p>
   </Link>)}
  </div></main>;
}
