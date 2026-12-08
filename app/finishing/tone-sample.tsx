import { toneBackground, toneCode, type Tone } from "./colors";

export function ToneSample({ tone, hero = false }: { tone: Tone; hero?: boolean }) {
  const size = hero ? 600 : 240;
  const src = "https://gnature.ru/cms-assets/" + tone[3] + "?width=" + size + "&height=" + size + "&fit=cover&format=webp";
  return <div style={{ ...toneBackground(tone[2]), position: "relative", overflow: "hidden" }}>
    <img alt={hero ? "Выкрас Gnature " + toneCode(tone[0]) + " «" + tone[1] + "»" : ""}
      src={src} width={size} height={size} loading={hero ? "eager" : "lazy"} decoding="async" referrerPolicy="no-referrer"
      style={{width:"100%",height:"100%",position:"absolute",inset:0,objectFit:"cover",color:"transparent"}} />
  </div>;
}
