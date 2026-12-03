import type { MapData } from '../sim';
import map1Json from './map1.json';
import map2Json from './map2.json';
import map3Json from './map3.json';

// JSON imports widen tuples, so cast once here; use these typed exports everywhere.
export const map1 = map1Json as unknown as MapData;
export const map2 = map2Json as unknown as MapData;
export const map3 = map3Json as unknown as MapData;
export const maps: MapData[] = [map1, map2, map3];
