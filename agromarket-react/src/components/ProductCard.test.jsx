import React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ProductCard from "./ProductCard";
import { renderWithProviders } from "../test/utils";

const honey = {
  id: 1,
  name: "Мёд алтайский",
  price: 4500,
  unit: "кг",
  image: "/images/honey.svg",
};

describe("ProductCard", () => {
  test("показывает название и цену с единицей измерения", () => {
    renderWithProviders(<ProductCard product={honey} />);

    expect(
      screen.getByRole("heading", { name: "Мёд алтайский" }),
    ).toBeInTheDocument();
    // toLocaleString('ru-RU') даёт «4 500» с неразрывным пробелом, поэтому \s
    expect(screen.getByText(/9\s999 тг \/ кг/)).toBeInTheDocument();
  });

  test("картинка имеет alt с названием товара", () => {
    renderWithProviders(<ProductCard product={honey} />);
    expect(screen.getByAltText("Мёд алтайский")).toHaveAttribute(
      "src",
      "/images/honey.svg",
    );
  });

  test("у обычной карточки нет бейджа «Товар недели»", () => {
    renderWithProviders(<ProductCard product={honey} />);
    expect(screen.queryByText("Товар недели")).not.toBeInTheDocument();
  });

  test("у выделенной карточки есть бейдж «Товар недели»", () => {
    renderWithProviders(<ProductCard product={honey} featured />);
    expect(screen.getByText("Товар недели")).toBeInTheDocument();
  });

  test("кнопка «В корзину» вызывает onAdd", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    renderWithProviders(<ProductCard product={honey} onAdd={onAdd} />);

    await user.click(screen.getByRole("button", { name: /в корзину/i }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });
});
