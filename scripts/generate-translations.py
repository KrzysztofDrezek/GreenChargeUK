
import html
import json
import sys
from pathlib import Path

import argostranslate.package  # type: ignore[import-untyped]
import argostranslate.translate  # type: ignore[import-untyped]

ROOT = Path(__file__).resolve().parent.parent

SOURCE = (
    ROOT
    / "scripts"
    / "i18n-output"
    / "dictionary-template.json"
)

OUTPUT = (
    ROOT
    / "apps"
    / "frontend"
    / "src"
    / "locales"
)

LANGUAGES = {
    "pl": "Polish",
    "de": "German",
    "fr": "French",
    "es": "Spanish",
}

PROTECTED_TEXTS = {
    "GreenChargeUK",
    "GreenCharge",
    "Open Charge Map",
    "OpenStreetMap contributors",
    "OSRM",
    "Europe/London",
    "UK Carbon Intensity API",
    "CCS Type 1",
    "CCS Type 2",
    "CHAdeMO",
    "NACS",
    "Type 1 (J1772)",
    "Type 2",
    "CO₂ (kg)",
    "gCO₂/kWh",
    "kg CO₂",
    "kg",
    "kW+",
    "kWh/100",
    "min",
}

OVERRIDES = {
    "pl": {
        "Dashboard": "Panel główny",
        "Find chargers": "Znajdź ładowarki",
        "Find Chargers": "Znajdź ładowarki",
        "Journey Planner": "Planer podróży",
        "Smart Charging": "Inteligentne ładowanie",
        "Smart charging": "Inteligentne ładowanie",
        "Reservations": "Rezerwacje",
        "Energy & Emissions": "Energia i emisje",
        "Energy &amp; Emissions": "Energia i emisje",
        "Settings": "Ustawienia",
        "Home": "Strona główna",
        "Chargers": "Ładowarki",
        "Bookings": "Rezerwacje",
        "More": "Więcej",
        "Clean energy": "Czysta energia",
        "Energy Mix": "Miks energetyczny",
        "Accessibility": "Dostępność",
        "Cancel": "Anuluj",
        "Refresh": "Odśwież",
    },
    "de": {
        "Dashboard": "Übersicht",
        "Find chargers": "Ladestationen finden",
        "Find Chargers": "Ladestationen finden",
        "Journey Planner": "Routenplaner",
        "Smart Charging": "Intelligentes Laden",
        "Smart charging": "Intelligentes Laden",
        "Reservations": "Reservierungen",
        "Energy & Emissions": "Energie und Emissionen",
        "Energy &amp; Emissions": "Energie und Emissionen",
        "Settings": "Einstellungen",
        "Home": "Startseite",
        "Chargers": "Ladestationen",
        "Bookings": "Buchungen",
        "More": "Mehr",
        "Clean energy": "Saubere Energie",
        "Energy Mix": "Energiemix",
        "Accessibility": "Barrierefreiheit",
        "Cancel": "Abbrechen",
        "Refresh": "Aktualisieren",
    },
    "fr": {
        "Dashboard": "Tableau de bord",
        "Find chargers": "Trouver des bornes",
        "Find Chargers": "Trouver des bornes",
        "Journey Planner": "Planificateur de trajet",
        "Smart Charging": "Recharge intelligente",
        "Smart charging": "Recharge intelligente",
        "Reservations": "Réservations",
        "Energy & Emissions": "Énergie et émissions",
        "Energy &amp; Emissions": "Énergie et émissions",
        "Settings": "Paramètres",
        "Home": "Accueil",
        "Chargers": "Bornes de recharge",
        "Bookings": "Réservations",
        "More": "Plus",
        "Clean energy": "Énergie propre",
        "Energy Mix": "Mix énergétique",
        "Accessibility": "Accessibilité",
        "Cancel": "Annuler",
        "Refresh": "Actualiser",
    },
    "es": {
        "Dashboard": "Panel principal",
        "Find chargers": "Buscar cargadores",
        "Find Chargers": "Buscar cargadores",
        "Journey Planner": "Planificador de viajes",
        "Smart Charging": "Carga inteligente",
        "Smart charging": "Carga inteligente",
        "Reservations": "Reservas",
        "Energy & Emissions": "Energía y emisiones",
        "Energy &amp; Emissions": "Energía y emisiones",
        "Settings": "Configuración",
        "Home": "Inicio",
        "Chargers": "Cargadores",
        "Bookings": "Reservas",
        "More": "Más",
        "Clean energy": "Energía limpia",
        "Energy Mix": "Mix energético",
        "Accessibility": "Accesibilidad",
        "Cancel": "Cancelar",
        "Refresh": "Actualizar",
    },
}


def read_json(file_path):
    with file_path.open("r", encoding="utf-8-sig") as file:
        return json.load(file)


def write_json(file_path, data):
    temporary = file_path.with_suffix(".tmp")

    with temporary.open("w", encoding="utf-8") as file:
        json.dump(
            data,
            file,
            ensure_ascii=False,
            indent=2,
        )
        file.write("\n")

    temporary.replace(file_path)


def install_model(language, available):
    installed = argostranslate.package.get_installed_packages()

    if any(
        item.from_code == "en"
        and item.to_code == language
        for item in installed
    ):
        print(f"Model en -> {language} already installed.")
        return

    model = next(
        (
            item
            for item in available
            if item.from_code == "en"
            and item.to_code == language
        ),
        None,
    )

    if model is None:
        raise RuntimeError(
            f"Translation model en -> {language} unavailable."
        )

    print(f"Downloading model en -> {language}...")

    argostranslate.package.install_from_path(
        model.download()
    )


def generate_dictionary(language, source):
    target = OUTPUT / f"{language}.json"

    existing = read_json(target) if target.exists() else {}

    result = {
        key: existing[key]
        for key in source
        if isinstance(existing.get(key), str)
        and existing[key].strip()
    }

    failures = {}
    total = len(source)

    print(f"\nGenerating {LANGUAGES[language]} dictionary")
    print(f"Existing entries: {len(result)}/{total}")

    for index, key in enumerate(source, start=1):
        if key in PROTECTED_TEXTS:
            result[key] = key

        elif key in OVERRIDES[language]:
            result[key] = OVERRIDES[language][key]

        elif key not in result:
            try:
                translated = argostranslate.translate.translate(
                    html.unescape(key),
                    "en",
                    language,
                ).strip()

                if not translated:
                    raise ValueError("Empty translation")

                result[key] = translated

            except Exception as error:  # noqa: BLE001
                failures[key] = str(error)

        if index % 25 == 0 or index == total:
            write_json(target, result)

            print(
                f"{language.upper()}: "
                f"{index}/{total} processed | "
                f"{len(result)} saved | "
                f"{len(failures)} failures",
                flush=True,
            )

    result = {
        key: result[key]
        for key in source
        if key in result
    }

    write_json(target, result)

    if failures:
        write_json(
            ROOT
            / "scripts"
            / "i18n-output"
            / f"{language}-failures.json",
            failures,
        )

    return {
        "language": language,
        "expected": total,
        "generated": len(result),
        "failed": total - len(result),
    }


def main():
    if not SOURCE.exists():
        raise FileNotFoundError(SOURCE)

    source = read_json(SOURCE)

    OUTPUT.mkdir(
        parents=True,
        exist_ok=True,
    )

    requested = sys.argv[1:] or list(LANGUAGES)

    for language in requested:
        if language not in LANGUAGES:
            raise ValueError(
                f"Unsupported language: {language}"
            )

    print("GreenChargeUK dictionary generator")
    print(f"Source entries: {len(source)}")
    print(f"Languages: {', '.join(requested)}")

    argostranslate.package.update_package_index()

    available = (
        argostranslate.package.get_available_packages()
    )

    report = []

    for language in requested:
        install_model(language, available)

        report.append(
            generate_dictionary(language, source)
        )

    print("\nTranslation report")
    print(json.dumps(report, indent=2))

    print(f"\nOutput directory: {OUTPUT}")
    print("Application components modified: 0")

    if any(item["failed"] for item in report):
        sys.exit(1)


if __name__ == "__main__":
    main()
