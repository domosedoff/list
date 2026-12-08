import type { Metadata } from "next";
import { deliveryReady } from "../../lib/site-delivery";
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
        <CartContents checkoutVersion={process.env.LIST_SITE_CHECKOUT_ENABLED === "true" ? process.env.LIST_SITE_CONSENT_POLICY_VERSION ?? null : null} deliveryEnabled={deliveryReady()} />
      </section>
    </main>
  );
}
