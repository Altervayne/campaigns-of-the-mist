// -- React Imports --
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import { Command } from 'cmdk';

// -- Store Imports --
import { useCharacterStore } from '@/lib/stores/characterStore';

// -- Utils Imports --
import { addressKey } from '@/lib/elementWindow/elementAddress';
import { liveElementItemType, liveElementName, liveElementTargets } from '@/lib/elementWindow/liveElement';
import { getItemTypeLabelKey } from '@/lib/utils/drawer-icons';

// -- Local Imports --
import { commonItemClass } from '../constants';

// -- Type Imports --
import type { LiveElementAddress } from '@/lib/elementWindow/liveElement';

interface PopOutCard_PickPageProps {
   onSelect: (address: LiveElementAddress, label: string) => void;
}

/**
 * Lists the active character's cards and journals in sheet order, then its trackers, each with a type badge
 * and its name; the palette filter narrows on both (they ride the row value).
 */
export const PopOutCard_PickPage = ({ onSelect }: PopOutCard_PickPageProps) => {
   const { t } = useTranslation();
   const character = useCharacterStore((state) => state.character);
   const targets = useMemo(() => (character ? liveElementTargets(character) : []), [character]);

   if (!character) return null;
   return (
      <Command.Group heading={t('CommandPalette.commands.popOutCard')}>
         {targets.map(({ address, element }) => {
            const name = liveElementName(element, t);
            const typeLabel = t(`Drawer.Types.${getItemTypeLabelKey(character.game, liveElementItemType(element))}`);
            return (
               <Command.Item key={addressKey(address)} value={`${name} ${typeLabel} ${element.id}`} onSelect={() => onSelect(address, name)} className={commonItemClass}>
                  <span className="mr-2 shrink-0 rounded bg-muted px-1.5 py-px text-[10px] font-bold tracking-wide text-muted-foreground uppercase">{typeLabel}</span>
                  <span className="min-w-0 flex-1 truncate">{name}</span>
               </Command.Item>
            );
         })}
      </Command.Group>
   );
};
