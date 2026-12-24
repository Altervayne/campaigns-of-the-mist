// -- React Imports --
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { resolvePortalIcon, PORTAL_ICON_NAMES } from '@/lib/board/portalIcons';

// -- Component Imports --
import { Scroller } from '@/components/ui/Scroller';

/**
 * A searchable `grid-cols-8` grid over the curated ~300-name icon catalog (statically imported, so the search
 * is instant and the bundle never balloons). Stores the icon NAME string; the selected name rings.
 */
export function IconPicker({ value, onPick }: { value: string; onPick: (name: string) => void }) {
   const { t } = useTranslation();
   const [search, setSearch] = useState('');
   const filtered = useMemo(() => {
      const term = search.trim().toLowerCase();
      return term ? PORTAL_ICON_NAMES.filter((name) => name.includes(term)) : PORTAL_ICON_NAMES;
   }, [search]);

   return (
      <div className="flex flex-col gap-1.5">
         <input
            type="text"
            value={search}
            placeholder={t('BoardView.portalIconSearch')}
            onChange={(event) => setSearch(event.target.value)}
            className="rounded-sm border border-border bg-background px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
         />
         {filtered.length === 0 ? (
            <div className="px-2 py-6 text-center text-sm text-muted-foreground">{t('BoardView.portalNoIcons')}</div>
         ) : (
            <Scroller className="max-h-44 rounded-md border border-border" viewportClassName="p-1">
               <div className="grid grid-cols-8 gap-1">
               {filtered.map((name) => {
                  const Icon = resolvePortalIcon(name);
                  const selected = name === value;
                  return (
                     <button
                        key={name}
                        type="button"
                        title={name}
                        aria-label={name}
                        onClick={() => onPick(name)}
                        className={cn(
                           'flex h-9 w-9 items-center justify-center rounded text-foreground hover:bg-muted cursor-pointer',
                           selected && 'ring-1 ring-primary bg-primary/10',
                        )}
                     >
                        <Icon className="h-4 w-4" />
                     </button>
                  );
               })}
               </div>
            </Scroller>
         )}
      </div>
   );
}
