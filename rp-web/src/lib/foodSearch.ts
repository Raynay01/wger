import 'server-only';

export type Ingredient = {
  id: number;
  name: string;
  brand: string;
  energy: number;
  protein: string;
  carbohydrates: string;
  fat: string;
  fiber: string | null;
  source_name: string;
  license_author: string;
};

/** What the food search boxes show of an ingredient, values per 100 g */
export function foodOption(i: Ingredient) {
  return {
    id: i.id,
    name: i.name,
    brand: i.brand,
    energy: i.energy,
    protein: Number(i.protein),
    carbohydrates: Number(i.carbohydrates),
    fat: Number(i.fat),
    source: i.source_name === 'Cadastro profissional' ? `Cadastro profissional (${i.license_author})` : i.source_name,
  };
}

/** Barcodes are 8 to 14 digits (EAN-8, UPC-A, EAN-13, GTIN-14) */
export function isBarcode(value: string): boolean {
  return /^\d{8,14}$/.test(value);
}
