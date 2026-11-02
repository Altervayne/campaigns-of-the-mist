// -- Utils Imports --
import { getEffectiveDeviceType } from '@/hooks/useDeviceType';
import { BREAKPOINT_DESK } from '@/lib/breakpoints';

// -- Type Imports --
import type { DeviceType } from '@/hooks/useDeviceType';

/**
 * Whether the viewport can host element windows: the desktop regime at full density. 1024 is the narrowest
 * width that fits a card window beside the workspace.
 */
export function canHostElementWindows(base: DeviceType, width: number): boolean {
   return base === 'desktop' && width >= BREAKPOINT_DESK;
}

/** The same gate read outside React, from the live device and viewport. */
export function canHostElementWindowsNow(): boolean {
   return canHostElementWindows(getEffectiveDeviceType(), window.innerWidth);
}
