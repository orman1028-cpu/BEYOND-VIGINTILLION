import type { FounderGiftVisualKey } from '../engine/types';

const assetUrl = (filename: string): string =>
  `${import.meta.env.BASE_URL}src/assets/images/${filename}`;

export const FOUNDER_GIFT_IMAGE_MAP: Record<FounderGiftVisualKey, string> = {
  tourbillon: assetUrl('gift_tourbillon_watch_1798618646733.jpg'),
  porcelain: assetUrl('gift_ming_vase_1798618644928.jpg'),
  bullion: assetUrl('gift_gold_bullion_1798618647223.jpg'),
  'fountain-pen': assetUrl('gift_fountain_pen_1798618645208.jpg'),
  diamond: assetUrl('gift_rare_diamond_1798618646266.jpg'),
  chronometer: assetUrl('gift_pocket_chronometer_1798618647932.jpg'),
};

export function getFounderGiftImage(visualKey: FounderGiftVisualKey): string {
  return FOUNDER_GIFT_IMAGE_MAP[visualKey] ?? FOUNDER_GIFT_IMAGE_MAP.tourbillon;
}
