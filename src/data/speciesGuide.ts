import rawSpecies from '../../veri/bitkiler.json';
import { CUSTOM_SPECIES_ID, type PlantSpecies } from '../types/plant';

export const SPECIES_LIST: PlantSpecies[] = rawSpecies as PlantSpecies[];

const speciesById = new Map<string, PlantSpecies>(
  SPECIES_LIST.map((item) => [item.id, item])
);

export function getSpeciesById(speciesId: string): PlantSpecies | null {
  if (speciesId === CUSTOM_SPECIES_ID) return null;
  return speciesById.get(speciesId) ?? null;
}

export function getSpeciesDisplayName(speciesId: string): string {
  const found = getSpeciesById(speciesId);
  return found ? found.ad : 'Özel bitki';
}
