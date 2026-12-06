import Image from "next/image";
import { catalogFamilyVisuals, fallbackFamilyIllustration, type CatalogFamilyImages } from "../../lib/site-family-images";

export function CatalogFamilyPhoto({ family, images }: { family: string; images: CatalogFamilyImages }) {
  const visual = Object.prototype.hasOwnProperty.call(catalogFamilyVisuals, family) ? catalogFamilyVisuals[family as keyof typeof catalogFamilyVisuals] : undefined;
  const icon = visual?.illustration ?? fallbackFamilyIllustration;
  const photo = visual && (images[`catalog.${visual.id}.photo`]
    || (visual.id === "terrace-board" ? images["catalog.deck-board.photo"] : undefined));
  return <span className="catalog-family-photo">
    <Image src={photo || `/images/${icon}`} alt="" fill unoptimized={Boolean(photo)} sizes="(max-width: 650px) 45vw, (max-width: 950px) 26vw, 18vw" />
    <span>{photo ? "Фото группы" : "Иллюстрация"}</span>
  </span>;
}
