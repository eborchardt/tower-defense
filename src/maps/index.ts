import type { MapData } from '../sim';
import map1Json from './map1.json';

// JSON imports widen tuples, so cast once here; use these typed exports everywhere.
export const map1 = map1Json as unknown as MapData;
export const maps: MapData[] = [map1];
