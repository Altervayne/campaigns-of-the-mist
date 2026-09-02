// -- React Imports --
import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

/*
 * The calibration confirm card: after two points are placed, the user enters the real length that segment
 * spans plus a unit label (with a few quick presets; any free-text unit is allowed). Confirm derives the
 * ratio; Cancel abandons the pick. Positioned by the caller near the drawn segment. Theme-tokened + frosted.
 */

/** Quick unit presets; the value is stored verbatim as the free-text unit label. */
const UNIT_PRESETS = ['mi', 'km', 'ft', 'm'] as const;

interface CalibratePopoverProps {
   /** Absolute position within the surface (screen coords). */
   style: CSSProperties;
   onConfirm: (realLength: number, unit: string) => void;
   onCancel: () => void;
}

export function CalibratePopover({ style, onConfirm, onCancel }: CalibratePopoverProps) {
   const { t } = useTranslation();
   const [length, setLength] = useState('');
   const [unit, setUnit] = useState('');

   const presetLabels: Record<(typeof UNIT_PRESETS)[number], string> = {
      mi: t('MapView.scale.unitMi'),
      km: t('MapView.scale.unitKm'),
      ft: t('MapView.scale.unitFt'),
      m: t('MapView.scale.unitM'),
   };

   const parsedLength = Number(length);
   const trimmedUnit = unit.trim();
   const valid = Number.isFinite(parsedLength) && parsedLength > 0 && trimmedUnit !== '';

   const confirm = () => {
      if (valid) onConfirm(parsedLength, trimmedUnit);
   };

   return (
      <div className={cn('pointer-events-auto absolute z-30 w-56 rounded-lg p-2.5', MAP_FROST)} style={style} onPointerDown={(event) => event.stopPropagation()}>
         <div className="flex flex-col gap-2">
            <label className="flex flex-col gap-1">
               <span className="text-xs font-medium text-muted-foreground">{t('MapView.scale.lengthLabel')}</span>
               <input
                  type="number"
                  min={0}
                  step="any"
                  autoFocus
                  value={length}
                  onChange={(event) => setLength(event.target.value)}
                  onKeyDown={(event) => { if (event.key === 'Enter') confirm(); }}
                  placeholder={t('MapView.scale.lengthPlaceholder')}
                  aria-label={t('MapView.scale.lengthLabel')}
                  className="h-8 rounded-md border border-border bg-background px-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
               />
            </label>

            <label className="flex flex-col gap-1">
               <span className="text-xs font-medium text-muted-foreground">{t('MapView.scale.unitLabel')}</span>
               <input
                  type="text"
                  value={unit}
                  onChange={(event) => setUnit(event.target.value)}
                  onKeyDown={(event) => { if (event.key === 'Enter') confirm(); }}
                  placeholder={t('MapView.scale.unitPlaceholder')}
                  aria-label={t('MapView.scale.unitLabel')}
                  className="h-8 rounded-md border border-border bg-background px-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
               />
            </label>

            <div className="flex flex-wrap gap-1">
               {UNIT_PRESETS.map((preset) => (
                  <button
                     key={preset}
                     type="button"
                     onClick={() => setUnit(preset)}
                     aria-pressed={trimmedUnit === preset}
                     className={cn(
                        'rounded-md border border-border px-2 py-0.5 text-xs transition-colors',
                        trimmedUnit === preset ? 'bg-muted text-foreground ring-1 ring-inset ring-ring/40' : 'text-muted-foreground hover:text-foreground',
                     )}
                  >
                     {presetLabels[preset]}
                  </button>
               ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-0.5">
               <button type="button" onClick={onCancel} className="rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground">
                  {t('Common.cancel')}
               </button>
               <button type="button" onClick={confirm} disabled={!valid} className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground disabled:opacity-50">
                  {t('MapView.scale.confirm')}
               </button>
            </div>
         </div>
      </div>
   );
}
