/*
 * Follows the writes of a store that saves piece by piece, so a flush can wait for the ones under way and say
 * whether any was lost. A piece whose write failed is not part of any later write, so its failure is
 * remembered until the document is read again. The exception is a value each write replaces as a whole, such as
 * a name: once a later write of it lands, nothing is missing.
 */

export interface WriteTracker {
   /** Follows `write`. When it fails the failure is remembered, for `value` alone when one is named. */
   track: <T>(write: Promise<T>, value?: string) => Promise<T>;
   /** Follows `write` for its duration only. Its failure loses no content. */
   wait: <T>(write: Promise<T>) => Promise<T>;
   /** Remembers a failure the write itself has already handled. */
   fail: () => void;
   /** Resolves once every write followed so far has settled. Never rejects. */
   settled: () => Promise<void>;
   /** Whether no failure is remembered. */
   allStored: () => boolean;
   /** Forgets the failures, once the document has been read again. */
   reset: () => void;
}

/**
 * @param isHarmless - Tells apart an error that loses nothing, such as writing to an item deleted meanwhile.
 */
export function createWriteTracker(isHarmless: (error: unknown) => boolean = () => false): WriteTracker {
   const underWay = new Set<Promise<unknown>>();
   const failedValues = new Set<string>();
   let lostPiece = false;

   const wait = <T>(write: Promise<T>): Promise<T> => {
      const followed: Promise<T> = write.finally(() => { underWay.delete(followed); });
      underWay.add(followed);
      return followed;
   };

   const record = async <T>(write: Promise<T>, value?: string): Promise<T> => {
      try {
         const result = await write;
         if (value !== undefined) failedValues.delete(value);
         return result;
      } catch (error) {
         if (!isHarmless(error)) {
            if (value === undefined) lostPiece = true;
            else failedValues.add(value);
         }
         throw error;
      }
   };

   return {
      track: (write, value) => wait(record(write, value)),
      wait,
      fail: () => { lostPiece = true; },
      settled: async () => { await Promise.allSettled([...underWay]); },
      allStored: () => !lostPiece && failedValues.size === 0,
      reset: () => {
         lostPiece = false;
         failedValues.clear();
      },
   };
}
