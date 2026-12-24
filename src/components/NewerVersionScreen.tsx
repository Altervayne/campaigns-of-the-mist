// -- React Imports --
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';

// -- Icon Imports --
import { RefreshCw } from 'lucide-react';

// -- Utils Imports --
import { reloadIntoLatestVersion } from '@/lib/utils/reloadIntoLatestVersion';
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { NewerVersionReason } from '@/lib/drawer/databaseVersionGuard';



/**
 * The full-screen stop shown once the database belongs to a newer version. Reloading is the only way out.
 * It reads nothing from the database, which is closed by the time this shows.
 */
export function NewerVersionScreen({ reason }: { reason: NewerVersionReason }) {
   const { t } = useTranslation();
   const [isReloading, setIsReloading] = useState(false);
   const buttonRef = useRef<HTMLButtonElement>(null);

   useEffect(() => { buttonRef.current?.focus(); }, []);

   const handleReload = () => {
      if (isReloading) return;
      setIsReloading(true);
      void reloadIntoLatestVersion();
   };

   const isUpgradedElsewhere = reason === 'upgraded-elsewhere';

   return (
      <div
         role="alertdialog"
         aria-modal="true"
         aria-labelledby="newer-version-title"
         aria-describedby="newer-version-description"
         className="fixed inset-0 z-50 flex items-center justify-center bg-background p-4 text-foreground"
      >
         <Card className="w-full max-w-md">
            <CardHeader>
               <CardTitle id="newer-version-title" className="type-document-title">
                  {isUpgradedElsewhere ? t('NewerVersion.upgradedElsewhereTitle') : t('NewerVersion.newerInstalledTitle')}
               </CardTitle>
            </CardHeader>
            <CardContent id="newer-version-description" className="space-y-2 text-sm text-muted-foreground">
               <p>{isUpgradedElsewhere ? t('NewerVersion.upgradedElsewhereBody') : t('NewerVersion.newerInstalledBody')}</p>
               <p>{t('NewerVersion.comesBack')}</p>
            </CardContent>
            <CardFooter>
               {/* Stays focusable while reloading, so focus never drops to the page behind the screen. */}
               <Button ref={buttonRef} onClick={handleReload} aria-disabled={isReloading} className="w-full gap-2">
                  <RefreshCw className={cn('h-4 w-4', isReloading && 'animate-spin motion-reduce:animate-none')} />
                  {isReloading ? t('NewerVersion.reloading') : t('NewerVersion.reload')}
               </Button>
            </CardFooter>
         </Card>
      </div>
   );
}
