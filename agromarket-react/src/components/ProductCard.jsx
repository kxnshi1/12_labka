import React from "react";
import AddToCartButton from "./AddToCartButton";
import StockEditor from "./StockEditor";

function ProductCard({ product, featured, isAdmin = false, onStockSaved }) {
  return (
    <article
      className={featured ? "card card--featured" : "card"}
      data-testid="product-card"
    >
      {featured && <span className="badge">Товар недели</span>}
      <img src={product.image} alt={product.name} />
      <h3>{product.name}</h3>
      <p className="price">
        {product.price.toLocaleString("ru-RU")} тг / {product.unit}
      </p>
      <AddToCartButton product={product} />
      {isAdmin && <StockEditor product={product} onSaved={onStockSaved} />}
    </article>
  );
}
export default ProductCard;
