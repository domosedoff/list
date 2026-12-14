// Selected rows from the supplied Gnature price list. Reference prices per package, not live ERP stock.
export const oilPriceList = [
  { title: "Масло универсальное", code: "425", packages: [["0,37 л", 1350], ["0,75 л", 1950], ["2,5 л", 5800], ["10 л", 21800]] },
  { title: "Масло для фасада", code: "280", packages: [["0,37 л", 1350], ["0,75 л", 2300], ["2,5 л", 7100], ["10 л", 26400]] },
  { title: "Масло для террасы", code: "277", packages: [["0,37 л", 1500], ["0,75 л", 2300], ["2,5 л", 6300], ["10 л", 24250]] },
  { title: "Масло для внутренних работ", code: "245", packages: [["0,37 л", 1400], ["0,75 л", 2200], ["2,5 л", 6400], ["10 л", 24400]] },
  { title: "Масло для пола", code: "266", packages: [["0,75 л", 2950], ["2,5 л", 8600]] },
  { title: "Масло белое", code: "461", packages: [["2,5 л", 9600], ["10 л", 36700]] },
  { title: "Масло для фасада", code: "285", packages: [["0,75 л", 3400], ["10 л", 35700]] },
  { title: "Грунтовочное масло", code: "870", packages: [["2,5 л", 2700], ["10 л", 9600]] },
  { title: "Масло для торцов", code: "860", packages: [["0,75 л", 2600], ["2,5 л", 7500]] },
  { title: "Воск для бани", code: "290", packages: [["0,2 л", 1300]] },
  { title: "Кисть для масла", code: "", packages: [["70 мм", 1000], ["100 мм", 1250]] },
] as const;

export type OilPriceRow = typeof oilPriceList[number];
export type OilSelection = { title: string; code: string; pack: string };

export function resolveOilSelection(rows: readonly OilPriceRow[], { title, code, pack }: OilSelection) {
  const titleRows = rows.filter((row) => row.title === title);
  const compounds = titleRows.length ? titleRows : rows.filter((row) => row.title === rows[0]?.title);
  const row = compounds.find((option) => option.code === code) ?? compounds[0];
  const size = row?.packages.find(([label]) => label === pack) ?? row?.packages[0];
  return { row, size, compounds };
}
