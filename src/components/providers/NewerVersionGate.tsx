// -- React Imports --
import { useSyncExternalStore, type ReactNode } from 'react';

// -- Component Imports --
import { NewerVersionScreen } from '@/components/NewerVersionScreen';

// -- Utils Imports --
import { getNewerVersionReason, subscribeToNewerVersion } from '@/lib/drawer/databaseVersionGuard';



/**
 * Replaces the app with the reload screen once a newer version owns the database. The app is unmounted
 * rather than covered: open editors commit their buffers on unmount, in time for the final saves, and no
 * dialog or shortcut stays reachable underneath.
 */
export function NewerVersionGate({ children }: { children: ReactNode }) {
   const reason = useSyncExternalStore(subscribeToNewerVersion, getNewerVersionReason);

   return reason ? <NewerVersionScreen reason={reason} /> : <>{children}</>;
}
