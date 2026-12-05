"""Create a deterministic, synthetic grain-market dataset for dashboard demos."""

import csv
import math
import random
from datetime import date, timedelta
from pathlib import Path


SEED = 20261204
ROW_COUNT = 100_000
START_DATE = date(2019, 1, 1)
END_DATE = date(2026, 12, 4)
OUTPUT = Path(__file__).resolve().parents[1] / "data" / "grain_dashboard_data.csv"
RNG = random.Random(SEED)

CROPS = {
    "Пшеница": {"price": 21.5, "harvest": 8, "varieties": ["Без сорта", "Лидия", "Алексеич", "Скипетр", "Таня"], "products": ["Мягкая", "Твёрдая"], "classes": ["3", "4", "5", "Без класса"]},
    "Ячмень": {"price": 18.8, "harvest": 8, "varieties": ["Без сорта", "Вакула", "Нур", "Суздалец"], "products": ["Кормовой", "Пивоваренный"], "classes": ["1", "2", "3", "Без класса"]},
    "Кукуруза": {"price": 20.7, "harvest": 9, "varieties": ["Без сорта", "Краснодарский 291", "РОСС 130", "Каскад"], "products": ["Кормовая", "Пищевая"], "classes": ["1", "2", "3", "Без класса"]},
    "Рожь": {"price": 18.4, "harvest": 8, "varieties": ["Без сорта", "Памяти Кунакбаева", "Таловская 15", "Вятка 2"], "products": ["Продовольственная", "Кормовая"], "classes": ["1", "2", "3", "4"]},
    "Овёс": {"price": 16.9, "harvest": 8, "varieties": ["Без сорта", "Скакун", "Яков", "Талисман"], "products": ["Продовольственный", "Кормовой"], "classes": ["1", "2", "3", "Без класса"]},
    "Гречиха": {"price": 31.0, "harvest": 9, "varieties": ["Без сорта", "Девятка", "Дикуль", "Деметра"], "products": ["Цельное зерно", "Крупяная"], "classes": ["1", "2", "3", "Без класса"]},
    "Горох": {"price": 25.0, "harvest": 8, "varieties": ["Без сорта", "Амиор", "Ямальский", "Фараон"], "products": ["Продовольственный", "Кормовой"], "classes": ["1", "2", "3", "Без класса"]},
    "Подсолнечник": {"price": 36.0, "harvest": 10, "varieties": ["Без сорта", "Лакомка", "Юпитер", "Саратовский 20"], "products": ["Масличный", "Кондитерский"], "classes": ["1", "2", "3", "Без класса"]},
    "Соя": {"price": 39.0, "harvest": 10, "varieties": ["Без сорта", "СибНИИК 315", "Лира", "Вилана"], "products": ["Пищевая", "Кормовая"], "classes": ["1", "2", "3", "Без класса"]},
    "Рапс": {"price": 37.5, "harvest": 8, "varieties": ["Без сорта", "Липецкий", "Форум", "Юбилейный"], "products": ["Озимый", "Яровой"], "classes": ["1", "2", "3", "Без класса"]},
    "Нут": {"price": 42.0, "harvest": 8, "varieties": ["Без сорта", "Приво 1", "Волгоградский 10", "Зоовит"], "products": ["Пищевой", "Кормовой"], "classes": ["1", "2", "3", "Без класса"]},
    "Чечевица": {"price": 49.0, "harvest": 8, "varieties": ["Без сорта", "Веховская", "Аида", "Рауза"], "products": ["Пищевая", "Кормовая"], "classes": ["1", "2", "3", "Без класса"]},
    "Просо": {"price": 23.0, "harvest": 9, "varieties": ["Без сорта", "Кинельское 3", "Саратовское 6", "Оренбургское 42"], "products": ["Пищевое", "Кормовое"], "classes": ["1", "2", "3", "4", "5", "6"]},
    "Тритикале": {"price": 18.9, "harvest": 8, "varieties": ["Без сорта", "Тайна", "Торнадо", "Алмаз"], "products": ["Озимое", "Яровое"], "classes": ["1", "2", "3", "Без класса"]},
    "Сорго": {"price": 18.0, "harvest": 9, "varieties": ["Без сорта", "Зерноградское 88", "Камышинское 11", "Премьера"], "products": ["Зерновое", "Кормовое", "Техническое"], "classes": ["1", "2", "3", "Без класса"]},
    "Лён": {"price": 43.0, "harvest": 8, "varieties": ["Без сорта", "Уральский", "ЛМ 98", "Северный"], "products": ["Масличный", "Пищевой"], "classes": ["1", "2", "3", "Без класса"]},
    "Горчица": {"price": 40.0, "harvest": 8, "varieties": ["Без сорта", "Рушана", "Юнона", "Ника"], "products": ["Сарептская", "Белая"], "classes": ["1", "2", "3", "Без класса"]},
    "Люпин": {"price": 22.0, "harvest": 8, "varieties": ["Без сорта", "Сидерат 38", "Надежда", "Пересвет"], "products": ["Кормовой", "Пищевой"], "classes": ["1", "2", "3", "Без класса"]},
}

REGIONS = {
    "Краснодарский край": 1.09, "Ростовская область": 1.07, "Ставропольский край": 1.06,
    "Воронежская область": 1.04, "Курская область": 1.02, "Липецкая область": 1.02,
    "Тамбовская область": 1.00, "Саратовская область": 0.97, "Волгоградская область": 0.98,
    "Орловская область": 1.00, "Белгородская область": 1.02, "Самарская область": 0.98,
    "Омская область": 0.94, "Алтайский край": 0.93, "Новосибирская область": 0.94,
    "Республика Татарстан": 0.99, "Республика Башкортостан": 0.96, "Оренбургская область": 0.95,
    "Челябинская область": 0.95, "Кировская область": 0.96,
}

YEAR_INDEX = {2019: 0.57, 2020: 0.62, 2021: 0.77, 2022: 1.00, 2023: 0.94,
              2024: 1.00, 2025: 1.09, 2026: 1.16}
MONTH_INDEX = {1: 1.03, 2: 1.02, 3: 1.02, 4: 1.01, 5: 1.00, 6: 0.99,
               7: 0.98, 8: 0.95, 9: 0.92, 10: 0.94, 11: 0.98, 12: 1.02}

FIELDS = [
    "ID записи", "Дата наблюдения", "Культура", "Сорт", "Тип продукции", "Класс",
    "Регион", "Год урожая", "Количество, т", "Цена, руб./кг", "Цена, руб./т",
    "Тип цены", "Влажность, %", "Сорная примесь, %", "Зерновая примесь, %",
    "Повреждённые зёрна, %", "Натура, г/л", "Белок, %", "Клейковина, %", "ИДК, ед.",
    "Число падения, с", "Крахмал, %", "Масличность, %", "Клетчатка, %",
    "Базис поставки", "Расстояние до элеватора, км", "Срок хранения, мес.",
    "Условия оплаты", "Тип продавца",
]


def clipped_normal(mean, sd, low, high):
    return min(high, max(low, RNG.gauss(mean, sd)))


def number(value, digits=2):
    if value is None:
        return ""
    return f"{value:.{digits}f}".replace(".", ",")


def random_day():
    span = (END_DATE - START_DATE).days
    return START_DATE + timedelta(days=RNG.randrange(span + 1))


def make_quality(crop):
    cereal = crop in {"Пшеница", "Ячмень", "Кукуруза", "Рожь", "Овёс", "Гречиха", "Просо", "Тритикале", "Сорго"}
    oilseed = crop in {"Подсолнечник", "Рапс", "Лён", "Горчица"}
    legume = crop in {"Горох", "Соя", "Нут", "Чечевица", "Люпин"}
    moisture_mean = 13.2 if oilseed else (13.8 if cereal else 13.5)
    moisture = clipped_normal(moisture_mean, 1.7, 8.0, 22.0)
    weed = clipped_normal(1.25, 0.8, 0.05, 6.0)
    grain_impurity = clipped_normal(1.8, 1.0, 0.1, 7.0)
    damaged = clipped_normal(1.0, 0.7, 0.0, 5.0)
    nature = clipped_normal({"Пшеница": 780, "Ячмень": 640, "Кукуруза": 720, "Рожь": 710,
                             "Овёс": 530, "Гречиха": 590, "Просо": 750, "Тритикале": 730,
                             "Сорго": 700}.get(crop, 0), 28, 430, 850) if cereal else None
    protein = clipped_normal(13.0 if crop == "Пшеница" else (37 if crop == "Соя" else (22 if legume else (19 if oilseed else 11.5))), 2.1, 7.0, 46.0) if cereal or legume or oilseed else None
    gluten = clipped_normal(23, 4.5, 12, 38) if crop == "Пшеница" else None
    idk = clipped_normal(85, 22, 35, 150) if crop == "Пшеница" else None
    falling = clipped_normal(260, 55, 100, 420) if crop in {"Пшеница", "Рожь", "Тритикале"} else None
    starch = clipped_normal(67, 3.2, 55, 75) if crop in {"Кукуруза", "Пшеница", "Ячмень", "Тритикале", "Сорго"} else None
    oil = clipped_normal({"Подсолнечник": 46, "Рапс": 42, "Лён": 42, "Горчица": 38, "Соя": 20}.get(crop, 0), 3.5, 12, 55) if crop in {"Подсолнечник", "Рапс", "Лён", "Горчица", "Соя"} else None
    fiber = clipped_normal(5.5, 1.2, 2, 12) if crop in {"Овёс", "Горох", "Соя", "Нут", "Чечевица", "Люпин"} else None
    return {"moisture": moisture, "weed": weed, "grain_impurity": grain_impurity,
            "damaged": damaged, "nature": nature, "protein": protein, "gluten": gluten,
            "idk": idk, "falling": falling, "starch": starch, "oil": oil, "fiber": fiber}


def make_row(index):
    crop = RNG.choice(tuple(CROPS))
    spec = CROPS[crop]
    observed = random_day()
    quality = make_quality(crop)
    region = RNG.choice(tuple(REGIONS))
    product = RNG.choice(spec["products"])
    grade = RNG.choice(spec["classes"])

    harvest_year = observed.year if observed.month >= spec["harvest"] else observed.year - 1
    harvest_year -= RNG.choices([0, 1, 2], weights=[0.89, 0.095, 0.015])[0]
    harvest_year = min(harvest_year, observed.year)

    quantity = min(1500.0, max(0.2, RNG.lognormvariate(math.log(32), 1.05)))
    price_kind = RNG.choices(["Сделка", "Предложение", "Спрос"], weights=[0.48, 0.37, 0.15])[0]
    type_factor = {"Сделка": 1.0, "Предложение": 1.025, "Спрос": 0.975}[price_kind]
    quality_factor = 1.0
    if quality["protein"] is not None:
        quality_factor += max(-0.035, min(0.035, (quality["protein"] - 13) * 0.004))
    quality_factor -= max(0, quality["moisture"] - 14) * 0.009
    quality_factor -= quality["weed"] * 0.008 + quality["grain_impurity"] * 0.004 + quality["damaged"] * 0.004
    grade_factor = {"1": 1.045, "2": 1.025, "3": 1.005, "4": 0.985, "5": 0.965,
                    "6": 0.95, "Без класса": 0.985}.get(grade, 1.0)
    volume_factor = max(0.91, min(1.05, 1.0 - 0.012 * math.log(max(quantity, 0.2) / 30)))
    price = (spec["price"] * YEAR_INDEX[observed.year] * MONTH_INDEX[observed.month]
             * REGIONS[region] * type_factor * max(0.82, quality_factor) * grade_factor
             * volume_factor * RNG.lognormvariate(0, 0.075))
    price = min(180.0, max(4.0, price))

    basis = RNG.choice(["EXW элеватор", "FCA склад продавца", "CPT станция", "CPT пункт назначения", "Самовывоз"])
    seller = RNG.choices(["Фермерское хозяйство", "Агрохолдинг", "Элеватор", "Трейдер", "Кооператив"],
                         weights=[34, 22, 18, 19, 7])[0]
    payment = RNG.choice(["Предоплата", "По факту отгрузки", "Отсрочка 7 дней", "Отсрочка 14 дней"])
    storage = max(0, (observed.year - harvest_year) * 12 + observed.month - spec["harvest"])

    values = [
        f"ZG{index:07d}", observed.isoformat(), crop, RNG.choice(spec["varieties"]), product, grade,
        region, harvest_year, number(quantity, 1), number(price, 2), str(round(price * 1000)), price_kind,
        number(quality["moisture"]), number(quality["weed"]), number(quality["grain_impurity"]),
        number(quality["damaged"]), number(quality["nature"], 0), number(quality["protein"]),
        number(quality["gluten"]), number(quality["idk"], 0), number(quality["falling"], 0),
        number(quality["starch"]), number(quality["oil"]), number(quality["fiber"]), basis,
        str(RNG.randint(3, 380)), str(min(48, storage)), payment, seller,
    ]
    return values


def main():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT.open("w", encoding="utf-8-sig", newline="") as file:
        writer = csv.writer(file, delimiter=";", lineterminator="\n")
        writer.writerow(FIELDS)
        for index in range(1, ROW_COUNT + 1):
            writer.writerow(make_row(index))
    print(f"Created {ROW_COUNT:,} rows: {OUTPUT}")
    print(f"Date range: {START_DATE.isoformat()} through {END_DATE.isoformat()}")
    print(f"Cultures: {len(CROPS)}; regions: {len(REGIONS)}; columns: {len(FIELDS)}")


if __name__ == "__main__":
    main()
