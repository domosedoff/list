import { getPageContent } from "../../lib/site-content";
export async function collections() {
 const {fields,images} = await getPageContent();
 const f:Record<string,string|undefined>=fields,b:Record<string,string|undefined>=images;
 const groups = [{key:"terraces",slug:"terraces",title:"Террасы",text:"Примеры террас и настилов из дерева."},{key:"woodFinishing",slug:"wood-finishing",title:"Отделка дерева",text:"Примеры оттенков и фактур дерева после отделки."}];
 for(const field of Object.keys(f)){
   const slug = /^gallery\.([a-z][a-z0-9-]{0,39})\.title$/u.exec(field)?.[1];
   if(slug && f[field] && !groups.some(g=>g.slug===slug)){
     groups.push({slug,key:slug,title:f[field]!,text:""});
   }
 }
 return groups.flatMap(g=>{
 const k="gallery."+g.key+".";
 const photos=[1,2,3,4].flatMap(i=>{const src=b[k+"photo"+i]; return src?[{src,caption:f[k+"caption"+i]}]:[]});
 const title=f[k+"title"]||g.title,text=f[k+"description"]||g.text;
 return photos.length?[{...g,photos,title,text,seoTitle:f[k+"seoTitle"]||title+" | ТОНЛЕС",seoDescription:f[k+"seoDescription"]||text||title}]:[];
 });
}
