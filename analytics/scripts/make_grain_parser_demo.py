"""Create unstructured, synthetic announcement texts from the demo dataset."""

import csv
import random
from pathlib import Path


HERE = Path(__file__).resolve().parents[1]
DATA = HERE / "data"
SOURCE = DATA / "grain_dashboard_data.csv"
OUTPUT = DATA / "grain_parser_demo_input.csv"
ROW_LIMIT = 1_000
RNG = random.Random(20261205)


def main():
    with SOURCE.open("r", encoding="utf-8-sig", newline="") as source, OUTPUT.open(
        "w", encoding="utf-8-sig", newline=""
    ) as output:
        reader = csv.DictReader(source, delimiter=";")
        writer = csv.writer(output, delimiter=";", lineterminator="\n")
        writer.writerow(["ID объявления", "Дата публикации", "Заголовок", "Описание"])
        for index, row in enumerate(reader, start=1):
            if index > ROW_LIMIT:
                break
            product = f", {row['Тип продукции']}" if row["Тип продукции"] else ""
            title = (
                f"{RNG.choice(['Продам', 'Предлагается'])} {row['Культура']}{product}, "
                f"урожай {row['Год урожая']}, {row['Регион']}"
            )
            quantity = row["Количество, т"]
            price_kg = row["Цена, руб./кг"]
            price_ton = row["Цена, руб./т"]
            if index % 3 == 0:
                quantity_display = f"{float(quantity.replace(',', '.')) * 1000:.0f} кг"
                quantity_label = "Объём партии"
            else:
                quantity_display = f"{quantity} т"
                quantity_label = RNG.choice(["Объём партии", "Количество"])
            if index % 2 == 0:
                price_display = f"{price_ton} руб./т"
            else:
                price_display = f"{price_kg} руб./кг"
            description = (
                f"{quantity_label}: {quantity_display}. Цена: {price_display}. "
                f"Влажность: {row['Влажность, %']}%. "
                f"Сорная примесь: {row['Сорная примесь, %']}%."
            )
            writer.writerow([f"DEMO{index:05d}", row["Дата наблюдения"], title, description])
    print(f"Created {ROW_LIMIT:,} synthetic announcement texts: {OUTPUT}")


if __name__ == "__main__":
    main()
