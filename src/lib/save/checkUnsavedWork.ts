/** Runs the check behind a tab's close. A failed one counts as unsaved, so the close asks instead of deleting. */
export async function checkUnsavedWork(check: () => Promise<boolean>): Promise<boolean> {
   try {
      return await check();
   } catch (error) {
      console.error('Checking a tab for unsaved work failed:', error);
      return true;
   }
}
