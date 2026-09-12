// Resolves a character's portrait to a `data:` URI for react-pdf's <Image>. The portrait lives in the
// content-addressed asset store (IMAGE_CARD `details.assetId`); an empty/missing assetId yields null so the
// view renders its empty frame.

import { getAsset } from '@/lib/assets/assetRepository';
import { blobToBase64 } from '@/lib/utils/export-import';
import type { Character, ImageCardDetails } from '@/lib/types/character';

/** Returns a base64 `data:` URI for the sheet portrait, or null when there is none (or it can't be read). */
export async function resolveCharacterPortrait(character: Character): Promise<string | null> {
   const portrait = character.cards.find((card) => card.cardType === 'IMAGE_CARD');
   if (!portrait) return null;
   const assetId = (portrait.details as ImageCardDetails).assetId;
   if (!assetId) return null;

   const record = await getAsset(assetId);
   if (!record) return null;
   const base64 = await blobToBase64(record.blob);
   return `data:${record.mimeType};base64,${base64}`;
}
