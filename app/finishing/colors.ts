export const gnaturePalette = "https://gnature.ru/collections/facades";

export const tones = [
  ["gn-2101", "Ледники Аляски", "#DBDEE0"],
  ["gn-2113", "Мадагаскарская ваниль", "#E3E1DA"],
  ["gn-2109", "Байкальская гладь", "#C0CACC"],
  ["gn-2102", "Скандинавский серый", "#6F6F6E"],
  ["gn-2107", "Лондонский туман", "#8F8C84"],
  ["gn-2110", "Пески Сахары", "#D4CC9F"],
  ["gn-2112", "Африканская саванна", "#C2936C"],
  ["gn-2120", "Итальянский капучино", "#947F5F"],
  ["gn-2116", "Греческая олива", "#85926B"],
  ["gn-2117", "Норвежские фьорды", "#4B5E4B"],
  ["gn-2115", "Балтийский берег", "#41434A"],
  ["gn-2118", "Японский клён", "#7B191D"],
] as const;

export function toneBackground(hex: string) {
  return { aspectRatio: "1.25", borderRadius: ".4rem", backgroundColor: hex };
}
