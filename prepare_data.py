
import pandas as pd
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
RAW_DIR = DATA_DIR / "raw"

PCE_FILE = RAW_DIR / "SAPCE2__ALL_AREAS_1997_2025.csv"
RPP_FILE = RAW_DIR / "SARPP_STATE_2008_2023.csv"
OUTPUT_FILE = DATA_DIR / "cost_of_living.csv"

YEARS = [str(year) for year in range(2008, 2024)]

PCE_CATEGORIES = {
    1: "total_spending",
    4: "vehicles",
    5: "furnishings",
    6: "recreational_goods",
    7: "other_durable_goods",
    9: "groceries",
    10: "clothing",
    11: "gasoline",
    12: "other_nondurable_goods",
    15: "housing_utilities",
    16: "healthcare",
    17: "transportation_services",
    18: "recreation",
    19: "food_accommodation",
    20: "financial_services",
    21: "other_services",
    22: "nonprofit_services"
}

RPP_CATEGORIES = {
    2: "real_per_capita_income",
    4: "real_per_capita_spending",
    5: "overall_price_index",
    6: "goods_price_index",
    7: "housing_price_index",
    8: "utilities_price_index",
    9: "services_price_index"
}


def prepare_dataset(file_path, categories):
    df = pd.read_csv(
        file_path,
        dtype={"GeoFIPS": str},
        encoding="latin1"
    )

    df.columns = df.columns.str.strip()

    df["GeoFIPS"] = (
        df["GeoFIPS"]
        .str.strip()
        .str.replace('"', "", regex=False)
    )

    df = df[
        df["GeoFIPS"].str.fullmatch(r"\d{2}000", na=False)
    ].copy()

    df = df[
        df["GeoFIPS"].str[:2].astype(int).between(1, 56)
    ].copy()

    df = df[df["LineCode"].isin(categories)].copy()

    df["state_id"] = df["GeoFIPS"].str[:2]
    df["state"] = df["GeoName"].str.strip()

    df["category"] = df["LineCode"].map(categories)

    df = df.melt(
        id_vars=["state_id", "state", "category"],
        value_vars=YEARS,
        var_name="year",
        value_name="value"
    )

    df["value"] = pd.to_numeric(
        df["value"].astype(str).str.replace(",", ""),
        errors="coerce"
    )

    df["year"] = df["year"].astype(int)

    df = df.pivot(
        index=["state_id", "state", "year"],
        columns="category",
        values="value"
    ).reset_index()

    df.columns.name = None

    return df


def main():
    print("Preparing consumer spending data...")

    pce = prepare_dataset(PCE_FILE, PCE_CATEGORIES)

    print("Preparing regional price data...")

    rpp = prepare_dataset(RPP_FILE, RPP_CATEGORIES)

    print("Merging datasets...")

    combined = pd.merge(
        pce,
        rpp,
        on=["state_id", "state", "year"],
        how="inner",
        validate="one_to_one"
    )

    combined = combined.sort_values(
        ["year", "state"]
    ).reset_index(drop=True)

    assert combined["state_id"].nunique() == 51
    assert combined["year"].nunique() == 16
    assert len(combined) == 816

    combined.to_csv(OUTPUT_FILE, index=False)

    print("\nDataset preparation complete!")
    print("-" * 45)

    print(f"Output: {OUTPUT_FILE.name}")
    print(f"Rows: {len(combined)}")
    print(f"Columns: {len(combined.columns)}")
    print(f"Locations: {combined['state'].nunique()}")

    print(
        f"Years: {combined['year'].min()} "
        f"- {combined['year'].max()}"
    )

    print(f"Missing values: {combined.isna().sum().sum()}")

    print("\nDataset columns:")
    print(combined.columns.tolist())

    print("\nSample data:")

    sample = combined[
        (combined["state"] == "Maryland") &
        (combined["year"] == 2023)
    ]

    print(sample.to_string(index=False))


if __name__ == "__main__":
    main()
