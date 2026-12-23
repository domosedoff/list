export default function DeliveryDataPage() {
  return <main className="page-shell section-space">
    <h1>Открытые данные расчёта доставки</h1>
    <p>Адреса и дорожный граф: <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>.
      Производные наборы доступны по <a href="https://opendatacommons.org/licenses/odbl/1-0/">Open Database License (ODbL) 1.0</a>.
      В наборах нет заказов, адресов клиентов или тарифов.</p>
    <ul>
      <li><a href="/delivery-data/osm-addresses.tar.zst">Скачать адресный индекс (18 МБ)</a></li>
      <li><a href="/delivery-data/osm-road-graph.tar.zst">Скачать дорожный граф Valhalla (212 МБ)</a></li>
    </ul>
    <p><a href="/delivery">Вернуться к оценке доставки</a></p>
  </main>;
}
