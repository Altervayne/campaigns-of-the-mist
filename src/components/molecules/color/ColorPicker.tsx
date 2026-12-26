// -- React Imports --
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

// -- Package Imports --
import { ColorPicker as PiquaColorPicker } from 'react-piqua-color';
import 'react-piqua-color/style.css';

/*
 * Thin adapter over `react-piqua-color` - our own published package, extracted from this app's
 * original in-house picker so fixes live upstream. The package is framework-agnostic and themes
 * through `--pqc-*` custom properties; we bind those to the app's theme tokens so the picker stays
 * palette-adaptive. Because the app tokens already re-resolve per game / custom theme and flip
 * under `.dark`, the picker follows all of it for free - no `pqc-dark` class needed.
 *
 * The `{ value, onChange }` contract is kept identical so ColorPopover and every consumer are
 * untouched. onChange fires continuously during a drag; `onColorCommitted` fires once when a value
 * settles (drag release, hex entry, swatch pick), for consumers that persist only on commit.
 */

interface ColorPickerProps {
   value: string;
   onChange: (hex: string) => void;
   /** Fires once a value settles (drag release / hex entry / swatch pick); use it to persist without churn. */
   onColorCommitted?: (hex: string) => void;
   /** Enable the opacity channel: adds an alpha slider and widens the emitted hex to `#RRGGBBAA`. */
   alpha?: boolean;
}

const channelColor = (hue: string) => `color-mix(in oklab, ${hue} 60%, var(--foreground))`;

// Package token -> app theme token. Thumb rings, mono font, and sizes keep the package defaults,
// which already match the original picker (120px SV square, 12px hue bar, 0.5rem radius, white thumbs).
const APP_THEME_TOKENS = {
   '--pqc-surface': 'var(--popover)',
   '--pqc-bg': 'var(--background)',
   '--pqc-text': 'var(--foreground)',
   '--pqc-muted': 'var(--muted-foreground)',
   '--pqc-border': 'var(--border)',
   '--pqc-accent': 'var(--ring)',
   // Each channel letter keeps its hue, pulled toward the text color so it reads on light and dark themes.
   '--pqc-label-r': channelColor('#e53935'),
   '--pqc-label-g': channelColor('#43a047'),
   '--pqc-label-b': channelColor('#1e88e5'),
   '--pqc-label-c': channelColor('#00acc1'),
   '--pqc-label-m': channelColor('#d81b60'),
   '--pqc-label-y': channelColor('#c49000'),
   '--pqc-label-h': 'var(--muted-foreground)',
   '--pqc-label-s': 'var(--muted-foreground)',
   '--pqc-label-l': 'var(--muted-foreground)',
   '--pqc-label-k': 'var(--muted-foreground)',
} as CSSProperties;

export function ColorPicker({ value, onChange, onColorCommitted, alpha }: ColorPickerProps) {
   const { t } = useTranslation();

   return (
      <PiquaColorPicker
         value={value}
         onChange={onChange}
         onColorCommitted={onColorCommitted ? (hex) => onColorCommitted(hex) : undefined}
         alpha={alpha}
         style={APP_THEME_TOKENS}
         labels={{
            saturationBrightness: t('ColorPicker.saturationBrightness'),
            saturationBrightnessValue: (saturation, brightness) => t('ColorPicker.saturationBrightnessValue', { saturation, brightness }),
            hue: t('ColorPicker.hue'),
            opacity: t('ColorPicker.opacity'),
            colorFormat: t('ColorPicker.colorFormat'),
            hexInput: t('ColorPicker.hexInput'),
            pickFromScreen: t('ColorPicker.pickFromScreen'),
            copyHex: t('ColorPicker.copyHex'),
            copied: t('ColorPicker.copied'),
            red: t('ColorPicker.red'),
            green: t('ColorPicker.green'),
            blue: t('ColorPicker.blue'),
            saturation: t('ColorPicker.saturation'),
            lightness: t('ColorPicker.lightness'),
            cyan: t('ColorPicker.cyan'),
            magenta: t('ColorPicker.magenta'),
            yellow: t('ColorPicker.yellow'),
            black: t('ColorPicker.black'),
         }}
      />
   );
}
