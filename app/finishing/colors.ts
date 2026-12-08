export const gnaturePalette = "https://gnature.ru/collections/facades";

export const tones = [
  ["gn-2101", "Ледники Аляски", "#DBDEE0", "91564de3-858f-403f-a6b2-9c51dfe5709c"],
  ["gn-2113", "Мадагаскарская ваниль", "#E3E1DA", "94fb185c-e9f7-4fa7-9eb1-a46ed6ca176c"],
  ["gn-2109", "Байкальская гладь", "#C0CACC", "ff67ec9a-5092-4a3b-83b0-5919520c5ba2"],
  ["gn-2102", "Скандинавский серый", "#6F6F6E", "cb1dd3c9-9181-4031-8eec-36def31e7e4d"],
  ["gn-2107", "Лондонский туман", "#8F8C84", "94f2853b-7237-49c3-8628-4e7e3901c5b7"],
  ["gn-2110", "Пески Сахары", "#D4CC9F", "916fe334-571b-4ea1-a34c-130f1658a1f8"],
  ["gn-2112", "Африканская саванна", "#C2936C", "67d337a4-0686-4b17-b657-e55cb8e997b4"],
  ["gn-2120", "Итальянский капучино", "#947F5F", "a70972ac-60ba-48b3-9111-66f760625279"],
  ["gn-2116", "Греческая олива", "#85926B", "2bf52da3-a280-49be-9a82-224dc9823995"],
  ["gn-2117", "Норвежские фьорды", "#4B5E4B", "4ee086e7-42b1-42c0-b905-c25c93ad8b0e"],
  ["gn-2115", "Балтийский берег", "#41434A", "c0a1c8e4-ef47-4ce5-8b8b-7470445c2142"],
  ["gn-2118", "Японский клён", "#7B191D", "c69d2e79-c326-45bb-9c15-92891c4b7dd9"],
] as const;

export function toneBackground(hex: string) {
  return { aspectRatio: "1.25", borderRadius: ".4rem", backgroundColor: hex };
}

export type Tone = (typeof tones)[number];
export function toneCode(slug: Tone[0]) {
  return slug.toUpperCase().replace("-", " ");
}
