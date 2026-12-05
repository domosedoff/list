import type { Metadata } from "next";
import CartContents from "./cart-contents";
import { deliveryQuoteOrigin } from "../api/site/delivery/quote/config";
import styles from "../catalog/catalog.module.css";

// Read the feature flag and credentials at request time, not image build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Корзина — Лиственница",
  description: "Выбранные материалы и отделка со склада 41-го км.",
};

export default function CartPage() {
  return (
    <main>
      <section className={`catalog-list page-shell ${styles.catalogPage}`} aria-label="Корзина">
        <CartContents deliveryQuoteEnabled={deliveryQuoteOrigin() !== null} />
      </section>
    </main>
  );
}
