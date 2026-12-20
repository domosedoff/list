import type { Metadata } from "next";
import { warehouseEstimateEnabled } from "../../lib/site-warehouse-estimate";
import { Breadcrumbs } from "../breadcrumbs";
import CartContents from "./cart-contents";
import styles from "../catalog/catalog.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Корзина — Лиственница",
  description: "Выбранные материалы и отделка со склада 41-го км.",
};

export default function CartPage() {
  return (
    <main>
      <section className={`catalog-list page-shell ${styles.catalogPage}`} aria-label="Корзина">
        <Breadcrumbs items={[{label:"Каталог",href:"/catalog"},{label:"Корзина"}]} />
        <CartContents checkoutVersion={process.env.LIST_SITE_CHECKOUT_ENABLED === "true" ? process.env.LIST_SITE_CONSENT_POLICY_VERSION ?? null : null} deliveryEnabled={warehouseEstimateEnabled()} pickupPilot={process.env.LIST_SITE_PICKUP_PILOT_ENABLED === "true"} />
      </section>
    </main>
  );
}
