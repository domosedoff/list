"use client";
import { useEffect, useState } from "react";
import type { AddressField, AddressHint } from "../../lib/site-address-index";

const initialCity = {value:"москва",label:"Москва"};
const labels = {city:"Город",street:"Улица",house:"Дом"};
type Point = {lat:number;lon:number};
function mapSource({lat,lon}:Point) {
  const bounds = [lon-.005,lat-.0027,lon+.005,lat+.0027].map(value=>value.toFixed(6)).join(",");
  const params = new URLSearchParams({bbox:bounds, layer:"mapnik", marker:`${lat},${lon}`});
  return "https://www.openstreetmap.org/export/embed.html?" + params;
}

export function AddressPicker({disabled,onChange}: {disabled:boolean; onChange:(address:string, exactHouse:boolean)=>void}) {
  const [values,setValues]=useState({city:"Москва",street:"",house:""});
  const [choices,setChoices]=useState<Partial<Record<AddressField,AddressHint>>>({city:initialCity});
  const [field,setField]=useState<AddressField|null>(null);
  const [hints,setHints]=useState<AddressHint[]>([]);
  const [failed,setFailed]=useState(false);
  const [mapAllowed,setMapAllowed]=useState(false);
  const q=field ? values[field].trim() : "";
  const cityKey=choices.city?.value ?? values.city.trim().toLowerCase().replaceAll("ё","е");
  const streetKey=choices.street?.value ?? "";
  const chosen=field ? choices[field] : undefined;
  const canSuggest=Boolean(field && !chosen && q.length>=(field==="house"?1:2) && (field!=="house" || streetKey));
  const point = choices.house ?? (field==="house" ? hints.find(hint => hint.value.toLowerCase()===q.toLowerCase()) : undefined);

  useEffect(()=>{
    if (!field || !canSuggest) return;
    const controller=new AbortController();
    const timer=setTimeout(()=>{
      void fetch("/api/site/address-suggestions",{method:"POST",headers:{"content-type":"application/json"},cache:"no-store",
        body:JSON.stringify({field,q,city:cityKey,street:streetKey}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(5000)])})
        .then(async r=>{
          if (!r.ok) throw Error("unavailable");
          const data=await r.json();
          if (!controller.signal.aborted) {setHints(data.items);setFailed(false);}
        }).catch(()=>{if(!controller.signal.aborted) setFailed(true);});
    },230);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[field,q,cityKey,streetKey,canSuggest]);

  function update(name:AddressField,value:string,hint?:AddressHint) {
    const next={...values,[name]:value};
    const selected={...choices,[name]:hint};
    if (name==="city") {next.street="";next.house="";delete selected.street;delete selected.house;}
    if (name==="street") {next.house="";delete selected.house;}
    setValues(next);setChoices(selected);setHints([]);setFailed(false);setField(hint?null:name);
    onChange(next.city.trim() && next.street.trim() && /^\d/u.test(next.house.trim())
      ? [next.city,next.street,next.house].map(v=>v.trim()).join(", ") : "",
      name==="house" && !!hint);
  }

  return <div className="delivery-address-picker">
    <div className="delivery-address-fields">
      {(["city","street","house"] as const).map(name=><div key={name} className="delivery-address-field"
        onBlur={event=>{if (!event.currentTarget.contains(event.relatedTarget)) {
          if (name==="house" && !choices.house && point) update("house",point.label,point);
          else {setField(null);setHints([]);}
        }}}>
        <label>{labels[name]}<input value={values[name]} autoComplete="off" maxLength={name==="house"?24:96} disabled={disabled}
          onFocus={()=>{setField(name);setHints([]);setFailed(false);}}
          onChange={event=>update(name,event.target.value)}
          onKeyDown={event=>{if(event.key==="Escape"){setField(null);setHints([]);} if(event.key==="ArrowDown")
            event.currentTarget.closest(".delivery-address-field")?.querySelector("button")?.focus();}}
          placeholder={name==="city"?"Москва":name==="street"?"Например, Тверская":"Номер дома"} /></label>
        {field===name && canSuggest && hints.length>0 && <ul className="delivery-address-hints" aria-label={`Подсказки: ${labels[name]}`}>
          {hints.map(hint=><li key={hint.value}><button type="button" onClick={()=>update(name,hint.label,hint)}>{hint.label}</button></li>)}
        </ul>}
      </div>)}
    </div>
    {field && failed && <small role="status">Подсказки временно недоступны. Можно ввести адрес вручную.</small>}
    {point && <label className="consent"><input type="checkbox" checked={mapAllowed} onChange={event=>setMapAllowed(event.target.checked)} />
      <span>Показать дом на карте OpenStreetMap (карта получит координаты).</span>
    </label>}
    {mapAllowed && typeof point?.lat==="number" && typeof point?.lon==="number" &&
      <iframe className="delivery-address-map" title="Точка доставки на карте OpenStreetMap"
        src={mapSource({lat:point.lat,lon:point.lon})} referrerPolicy="no-referrer" />}
    <small className="delivery-address-attribution">Подсказки: <a href="https://www.openstreetmap.org/copyright" rel="noreferrer">© OpenStreetMap contributors</a>.</small>
  </div>;
}
