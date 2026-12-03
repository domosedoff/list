import type { Metadata } from "next";
import CartContents from "./cart-contents";
import styles from "../catalog/catalog.module.css";

export const metadata: Metadata = {
  title: "Корзина — Лиственница",
  description: "Выбранные материалы и отделка со склада 41-го км.",
};

export default function CartPage() {
  return (
    <main>
      <section className={`catalog-list page-shell ${styles.catalogPage}`} aria-label="Корзина">
        <CartContents />
      </section>
    </main>
  );
}
