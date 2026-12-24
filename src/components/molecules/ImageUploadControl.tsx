// -- React Imports --
import { useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Image as ImageIcon, Upload } from 'lucide-react';

// -- Component Imports --
import { MistSpinner } from '@/components/molecules/MistSpinner';

// -- Utils Imports --
import { ACCEPT_IMAGE } from '@/lib/utils/fileAccept';

// -- Pipeline / Asset Store --
import { processImage } from '@/lib/assets/processImage';
import { storeAsset } from '@/lib/assets/assetRepository';

// -- Hook Imports --
import { useImageCropper } from '@/hooks/useImageCropper';

/**
 * A free crop through `processImage -> storeAsset`, reporting the stored hash AND the cropped image's aspect
 * (width/height). Shows Upload when empty, Change once set. A failed crop/process leaves the current image
 * untouched.
 */
export function ImageUploadControl({ assetId, onUploaded }: { assetId: string; onUploaded: (assetId: string, aspect: number) => void }) {
   const { t } = useTranslation();
   const [isProcessing, setIsProcessing] = useState(false);
   const fileInputRef = useRef<HTMLInputElement>(null);
   const { open: openCropper, dialog: cropperDialog } = useImageCropper();

   const handleFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = ''; // allow re-picking the same file
      if (!file) return;
      const cropped = await openCropper(file, { aspect: 'free' });
      if (!cropped) return;
      setIsProcessing(true);
      try {
         const processed = await processImage(cropped);
         await storeAsset(processed);
         const aspect = processed.height > 0 ? processed.width / processed.height : 1;
         onUploaded(processed.hash, aspect);
      } catch {
         // Leaves the existing image untouched.
      } finally {
         setIsProcessing(false);
      }
   };

   return (
      <>
         <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isProcessing}
            className="flex w-full items-center justify-center gap-2 rounded-sm border border-dashed border-border px-3 py-2 text-sm text-muted-foreground hover:border-foreground hover:text-foreground transition-colors cursor-pointer disabled:cursor-default"
         >
            {isProcessing ? <MistSpinner variant="disc" size={16} /> : assetId ? <ImageIcon className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
            <span>{assetId ? t('BoardView.imageChange') : t('BoardView.imageUpload')}</span>
         </button>
         <input ref={fileInputRef} type="file" accept={ACCEPT_IMAGE} className="hidden" onChange={handleFileSelected} />
         {cropperDialog}
      </>
   );
}
