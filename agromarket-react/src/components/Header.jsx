import React from "react";
import { useCart } from "../context/CartContext";

function Header({ user = null, onNavigate = () => {} }) {
  const { count } = useCart();
  return (
    <header className="site-header">
      <a href="#catalog" className="logo" onClick={() => onNavigate("catalog")}>
        АгроМаркет <span>🌾</span>
      </a>
      <nav aria-label="Основная навигация">
        <ul className="nav-links">
          <li>
            <a href="#catalog" onClick={() => onNavigate("catalog")}>
              Каталог
            </a>
          </li>
          <li>
            <a href="#delivery" onClick={() => onNavigate("catalog")}>
              Доставка
            </a>
          </li>
          <li>
            <a href="#contact" onClick={() => onNavigate("catalog")}>
              Контакты
            </a>
          </li>
          {user && (
            <li>
              <button type="button" onClick={() => onNavigate("orders")}>
                Мои заказы
              </button>
            </li>
          )}
          {user?.role === "admin" && (
            <li>
              <button type="button" onClick={() => onNavigate("incoming")}>
                Заказы на товары
              </button>
            </li>
          )}
        </ul>
      </nav>
      <button
        type="button"
        className="cart"
        aria-label={`Товаров в корзине: ${count}`}
        onClick={() => onNavigate("cart")}
      >
        Корзина: {count} 🛒
      </button>
    </header>
  );
}
export default Header;
