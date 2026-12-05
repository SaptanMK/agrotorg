"""Local prototype for extracting grain offer fields from announcement text.

This prototype processes CSV files supplied by the user. It does not access the
internet or scrape live marketplaces. Expected input columns are ID, Дата
публикации, Заголовок, and Описание (or a single Текст объявления column).
"""

import argparse
import csv
import hashlib
import re
from pathlib import Path


NUMBER = r"\d+(?:[ \u00a0\u202f]\d{3})*(?:[.,]\d+)?"
PRICE_RE = re.compile(
    rf"(?P<number>{NUMBER})\s*(?:₽|руб(?:ля|лей)?\.?|р\.?)\s*(?:/\s*|\bза\s*)"
    r"(?P<unit>кг|килограмм\w*|тн|тонн\w*|тонна\w*|т)\b",
    re.IGNORECASE,
)
QUANTITY_RE = re.compile(
    rf"(?:объем(?:\s+партии)?|количество(?:\s+партии)?|масса(?:\s+партии)?|партия)"
    rf"\s*[:=—-]?\s*(?P<number>{NUMBER})\s*"
    r"(?P<unit>кг|килограмм\w*|тн|тонн\w*|тонна\w*|т)\b",
    re.IGNORECASE,
)
HARVEST_RE = re.compile(r"(?:год\s+урожая|урожай)\s*[:=—-]?\s*((?:19|20)\d{2})\b", re.IGNORECASE)
MOISTURE_RE = re.compile(rf"(?:влажность|влага)\s*[:=—-]?\s*(?P<number>{NUMBER})\s*%", re.IGNORECASE)
WEED_RE = re.compile(
    rf"(?:сорная\s+примесь|сорность|засоренность)\s*[:=—-]?\s*(?P<number>{NUMBER})\s*%",
    re.IGNORECASE,
)

CULTURES = [
    ("Пшеница", ("пшеница",)), ("Ячмень", ("ячмень",)), ("Кукуруза", ("кукуруза",)),
    ("Рожь", ("рожь",)), ("Овёс", ("овес", "овёс")), ("Гречиха", ("гречиха",)),
    ("Горох", ("горох",)), ("Подсолнечник", ("подсолнечник",)), ("Соя", ("соя",)),
    ("Рапс", ("рапс",)), ("Нут", ("нут",)), ("Чечевица", ("чечевица",)),
    ("Просо", ("просо",)), ("Тритикале", ("тритикале",)), ("Сорго", ("сорго",)),
    ("Лён", ("лен", "лён")), ("Горчица", ("горчица",)), ("Люпин", ("люпин",)),
]
REGIONS = [
    "Краснодарский край", "Ростовская область", "Ставропольский край", "Воронежская область",
    "Курская область", "Липецкая область", "Тамбовская область", "Саратовская область",
    "Волгоградская область", "Орловская область", "Белгородская область", "Самарская область",
    "Омская область", "Алтайский край", "Новосибирская область", "Республика Татарстан",
    "Республика Башкортостан", "Оренбургская область", "Челябинская область", "Кировская область",
]

OUTPUT_FIELDS = [
    "ID объявления", "Дата публикации", "Культура", "Регион", "Год урожая", "Объём, т",
    "Цена, руб./кг", "Влажность, %", "Сорная примесь, %", "Статус проверки",
    "Замечания", "Заголовок", "Исходный текст",
]


def norm(text):
    return str(text or "").casefold().replace("ё", "е")


def parse_number(value):
    return float(re.sub(r"[\s\u00a0\u202f]", "", value).replace(",", "."))


def format_number(value, digits=2):
    if value is None:
        return ""
    rendered = f"{value:.{digits}f}".rstrip("0").rstrip(".") if digits else str(round(value))
    return rendered.replace(".", ",")


def get_value(row, *names):
    by_normalized_name = {norm(key).strip(): value for key, value in row.items() if key}
    for name in names:
        value = by_normalized_name.get(norm(name).strip())
        if value:
            return value.strip()
    return ""


def extract_culture(text):
    normalized = norm(text)
    for culture, aliases in CULTURES:
        for alias in aliases:
            if re.search(rf"(?<![а-яa-z]){re.escape(norm(alias))}(?![а-яa-z])", normalized):
                return culture
    return ""


def extract_region(text):
    normalized = norm(text)
    for region in sorted(REGIONS, key=len, reverse=True):
        if norm(region) in normalized:
            return region
    return ""


def parse_price(text, notes):
    match = PRICE_RE.search(norm(text))
    if not match:
        notes.append("Не найдена цена с единицей измерения")
        return None
    price = parse_number(match.group("number"))
    unit = norm(match.group("unit"))
    if unit.startswith("т") or unit.startswith("тон"):
        price /= 1000
    if not 0 < price <= 1000:
        notes.append("Цена вне допустимого диапазона")
        return None
    return price


def parse_quantity(text, notes):
    match = QUANTITY_RE.search(norm(text))
    if not match:
        notes.append("Не найден объём партии")
        return None
    quantity = parse_number(match.group("number"))
    unit = norm(match.group("unit"))
    if unit == "кг" or unit.startswith("килограмм"):
        quantity /= 1000
    if not 0 < quantity <= 1_000_000:
        notes.append("Объём вне допустимого диапазона")
        return None
    return quantity


def parse_optional_measure(pattern, text, label, notes):
    match = pattern.search(norm(text))
    if not match:
        notes.append(f"Не найдена характеристика: {label}")
        return None
    value = parse_number(match.group("number"))
    if not 0 <= value <= 100:
        notes.append(f"{label}: значение вне диапазона 0–100%")
        return None
    return value


def parse_record(row, seen_hashes):
    identifier = get_value(row, "ID объявления", "ID", "Идентификатор")
    posted = get_value(row, "Дата публикации", "Дата")
    title = get_value(row, "Заголовок", "Название")
    description = get_value(row, "Описание", "Текст объявления", "Текст")
    text = " ".join(part for part in (title, description) if part)
    notes = []

    culture = extract_culture(text)
    region = extract_region(text)
    harvest_match = HARVEST_RE.search(norm(text))
    harvest_year = int(harvest_match.group(1)) if harvest_match else None
    if not culture:
        notes.append("Не распознана культура")
    if not region:
        notes.append("Не распознан регион")
    if harvest_year is None:
        notes.append("Не найден год урожая")

    quantity = parse_quantity(text, notes)
    price = parse_price(text, notes)
    moisture = parse_optional_measure(MOISTURE_RE, text, "влажность", notes)
    weed = parse_optional_measure(WEED_RE, text, "сорная примесь", notes)

    fingerprint = hashlib.sha256(norm(" ".join((title, description))).encode("utf-8")).hexdigest()
    duplicate = fingerprint in seen_hashes
    seen_hashes.add(fingerprint)
    if duplicate:
        notes.append("Повтор текста объявления")

    required_missing = any(value is None or value == "" for value in (culture, region, harvest_year, quantity, price))
    status = "Повтор" if duplicate else ("Проверить" if required_missing else "Распознано")
    if status == "Распознано" and notes:
        status = "Распознано с пропусками"

    return {
        "ID объявления": identifier,
        "Дата публикации": posted,
        "Культура": culture,
        "Регион": region,
        "Год урожая": harvest_year or "",
        "Объём, т": format_number(quantity),
        "Цена, руб./кг": format_number(price),
        "Влажность, %": format_number(moisture),
        "Сорная примесь, %": format_number(weed),
        "Статус проверки": status,
        "Замечания": "; ".join(notes),
        "Заголовок": title,
        "Исходный текст": description,
    }


def parse_file(source, destination):
    seen_hashes = set()
    count = 0
    with source.open("r", encoding="utf-8-sig", newline="") as input_file, destination.open(
        "w", encoding="utf-8-sig", newline=""
    ) as output_file:
        reader = csv.DictReader(input_file, delimiter=";")
        writer = csv.DictWriter(output_file, fieldnames=OUTPUT_FIELDS, delimiter=";", lineterminator="\n")
        writer.writeheader()
        for row in reader:
            writer.writerow(parse_record(row, seen_hashes))
            count += 1
    return count


def main():
    parser = argparse.ArgumentParser(description="Parse synthetic or user-supplied grain announcement text from CSV.")
    parser.add_argument("input", type=Path, help="Semicolon-delimited UTF-8 CSV with announcement text")
    parser.add_argument("output", type=Path, help="Path for normalized output CSV")
    args = parser.parse_args()
    count = parse_file(args.input, args.output)
    print(f"Parsed {count:,} announcement rows into {args.output}")


if __name__ == "__main__":
    main()
