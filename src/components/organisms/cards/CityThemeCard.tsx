// -- React Imports --
import React, { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';

// -- Basic UI Imports --
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Scroller } from '@/components/ui/Scroller';

// -- Icon Imports --
import { Flame, Circle, PlusCircle, Disc2 } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Component Imports --
import { CardHeaderMolecule } from '@/components/molecules/cards/CardHeader';
import { CardSectionHeader } from '@/components/molecules/cards/CardSectionHeader';
import { TagItem } from '@/components/molecules/TagItem';
import { PipTracker } from '@/components/molecules/PipTracker';
import { BlandTagItem } from '@/components/molecules/BlandTagItem';
import { CardFlipWrapper } from '@/components/molecules/cards/CardFlipWrapper';

// -- Store and Hook Imports --
import type { DraggableAttributes } from '@dnd-kit/core';
import type { SyntheticListenerMap } from '@dnd-kit/core/dist/hooks/utilities';
import { useCharacterActions } from '@/lib/stores/characterStore';
import { useAppSettingsStore } from '@/lib/stores/appSettingsStore';
import { useManualScroll } from '@/hooks/useManualScroll';
import { useToolbarReveal } from '@/hooks/toolbarReveal';
import { useInputDebouncer } from '@/hooks/useInputDebouncer';
import { useCardViewMode } from '@/hooks/useCardViewMode';
import { useLiveCardDetails } from '@/hooks/character-sheet/useLiveCardDetails';

// -- Type Imports --
import type { Card as CardData, CardDetails, CityThemeDetails, CityCrewDetails, Tag, BlandTag } from '@/lib/types/character';

type ThemeDetails = CityThemeDetails | CityCrewDetails;

interface CityThemeCardProps {
   card: CardData;
   isEditing?: boolean;
   isSnapshot?: boolean;
   isDrawerPreview?: boolean;
   isBoardEmbed?: boolean;
   isMobile?: boolean;
   useVerticalStack?: boolean;
   dragAttributes?: DraggableAttributes;
   dragListeners?: SyntheticListenerMap;
   onEditCard?: () => void;
   onExport?: () => void;
}



export const CityThemeCard = React.memo(
   React.forwardRef<HTMLDivElement, CityThemeCardProps>(
      ({ card, isEditing=false, isSnapshot, isDrawerPreview, isBoardEmbed=false, isMobile=false, useVerticalStack, dragAttributes, dragListeners, onEditCard, onExport }, ref) => {
      const { t: t } = useTranslation();
      const actions = useCharacterActions();
      const details = card.details as ThemeDetails;

      const { isRevealed, revealHandlers } = useToolbarReveal(card.id, isDrawerPreview);

      const globalCardViewMode = useAppSettingsStore((state) => state.isSideBySideView ? 'SIDE_BY_SIDE' : 'FLIP');
      const effectiveViewMode = useMemo(() => card.viewMode || globalCardViewMode, [card.viewMode, globalCardViewMode]);

      const tagsScrollRef = useRef<HTMLDivElement>(null);
      const mysteryScrollRef = useRef<HTMLDivElement>(null);
      const improvementsScrollRef = useRef<HTMLDivElement>(null);

      useManualScroll(tagsScrollRef);
      useManualScroll(mysteryScrollRef);
      useManualScroll(improvementsScrollRef);



      const cardTypeClass = (() => {
         if (card.cardType === 'CHARACTER_THEME') {
            // City of Mist uses -com suffix to differentiate from Otherscape
            return `card-type-${(details as CityThemeDetails).themeType.toLowerCase().replace(/\s+/g, '-')}-com`;
         }
         if (card.cardType === 'GROUP_THEME') {
            return 'card-type-crew-com';
         }
         return '';
      })();



      // Commits one key. `updateCardDetails` merges, so the patch stays narrow - spreading the render's
      // `details` here would write every other key back at its render-time value and revert whatever
      // landed since, including a debounced field that has already flushed.
      const handleDetailChange = (field: string, value: number | string | Tag | Tag[] | BlandTag[] | null) => {
         actions.updateCardDetails(card.id, { [field]: value } as Partial<CardDetails>);
      };

      // The main tag is a nested object, so a patch has to rebuild it. Rebuilding from the LIVE details
      // rather than the render's keeps a sibling key (name / isActive / isScratched) from being reverted
      // by a commit whose render predates it.
      const liveDetails = useLiveCardDetails<ThemeDetails>(card.id, details);
      const commitMainTag = (updates: Partial<Tag>) => {
         actions.updateCardDetails(card.id, { mainTag: { ...liveDetails().mainTag, ...updates } });
      };

      const { handleCycleViewMode } = useCardViewMode(card);



      // ###########################
      // ###   INPUT DEBOUNCER   ###
      // ###########################

      // ==================
      //  Main Tag
      // ==================
      const [localMainTagName, setLocalMainTagName] = useInputDebouncer(
         details.mainTag.name,
         (value) => commitMainTag({ name: value })
      );

      // ==================
      //  Mystery/Identity Text
      // ==================
      const mysteryOrIdentity = card.cardType === 'CHARACTER_THEME' ? (details as CityThemeDetails).mystery : (details as CityCrewDetails).identity;
      const [localMystery, setLocalMystery] = useInputDebouncer(
         mysteryOrIdentity,
         (value) => {
            if (card.cardType === 'CHARACTER_THEME') {
               actions.updateCardDetails(card.id, { mystery: value });
            } else if (card.cardType === 'GROUP_THEME') {
               actions.updateCardDetails(card.id, { identity: value });
            }
         }
      );



      const CardFront = (
         <Card className={cn(
            isMobile ? "w-full h-full" : "w-62.5 h-150",
            "flex flex-col border-2 shadow-lg p-0 overflow-hidden gap-0",
            "bg-card-paper-bg text-card-paper-fg border-card-border",
            "relative z-0",
            cardTypeClass,
            {"h-30 shadow-none pointer-events-none border-2 border-card-border": isDrawerPreview}
         )}>
            <CardHeader className="p-0">
               {card.cardType === 'CHARACTER_THEME' ? (
                  <CardHeaderMolecule
                     title={(details as CityThemeDetails).themebook}
                     type={(details as CityThemeDetails).themeType}
                     game="CITY_OF_MIST"
                     className={cn("bg-card-header-bg text-card-header-fg")}
                  />
               ) : (
                  <CardHeaderMolecule title={t('ThemeCard.crewThemeTitle')} />
               )}
               <div className="px-2 text-xs font-semibold text-center">
                  <span>{t('Common.power')}</span> • <span className="text-destructive/50">{t('Common.weakness')}</span>
               </div>
            </CardHeader>

            <CardContent className="grow flex flex-col pt-2 px-0 overflow-hidden min-h-0">
               <div className="w-full text-center px-1 py-2.5 shrink-0 flex justify-between items-center gap-2 border-y border-card-accent/30">
                  <div className="w-6">
                     {!isEditing && (
                        <Button variant="ghost" size="icon" className="h-6 w-6 cursor-pointer touch-target" onClick={() => commitMainTag({ isActive: !details.mainTag.isActive })}>
                           {details.mainTag.isActive ? <Disc2 className="h-5 w-5 text-card-paper" /> : <Circle className="h-4 w-4" />}
                        </Button>
                     )}
                  </div>
                  {isEditing ? (
                     <Input
                        className="text-xl font-bold text-center grow border-0 shadow-none"
                        placeholder={t('Common.writeYourMainTag')}
                        value={localMainTagName}
                        onChange={(e) => setLocalMainTagName(e.target.value)}
                     />
                  ) : (
                     <h2 className={cn("text-xl font-bold", details.mainTag.isScratched ? 'line-through opacity-50' : details.mainTag.isActive && 'underline')}>
                        {details.mainTag.name || `[${t('Common.noName')}]`}
                     </h2>
                  )}
                  <div className="w-6">
                     {!isEditing && (
                        <Button variant="ghost" size="icon" className="h-6 w-6 cursor-pointer touch-target" onClick={() => commitMainTag({ isScratched: !details.mainTag.isScratched })}>
                           <Flame className={cn('h-4 w-4', details.mainTag.isScratched && 'text-destructive fill-destructive')} />
                        </Button>
                     )}
                  </div>
               </div>
               <Scroller ref={tagsScrollRef} className="grow min-w-0" viewportClassName="flex flex-col align-middle overscroll-contain">
                  {details.powerTags.map((tag, index) => <TagItem key={tag.id} cardId={card.id} tag={tag} tagType="power" isEditing={isEditing} index={index} />)}
                  {isEditing && <Button variant="ghost" size="sm" className="m-2 border border-dashed cursor-pointer" onClick={() => actions.addTag(card.id, 'powerTags')}><PlusCircle className="h-4 w-4 mr-2"/>{t('ThemeCard.addPowerTag')}</Button>}

                  {details.weaknessTags.map((tag, index) => <TagItem key={tag.id} cardId={card.id} tag={tag} tagType="weakness" isEditing={isEditing} index={index} />)}
                  {isEditing && <Button variant="ghost" size="sm" className="m-2 border border-dashed cursor-pointer" onClick={() => actions.addTag(card.id, 'weaknessTags')}><PlusCircle className="h-4 w-4 mr-2"/>{t('ThemeCard.addWeaknessTag')}</Button>}
               </Scroller>
            </CardContent>

            {!isDrawerPreview &&
               <CardFooter className="p-0 flex flex-col min-h-[37%] max-h-[37%]">
                  <CardSectionHeader title={`${card.cardType === 'GROUP_THEME' ? t('Common.identity') : ((details as CityThemeDetails).themeType === 'Mythos' ? t('ThemeCard.mysteryTitle') : t('Common.identity'))}`}></CardSectionHeader>
                  <Scroller ref={mysteryScrollRef} className="w-full grow min-w-0" viewportClassName="h-full overscroll-contain">
                     {isEditing ? (
                        <Textarea
                           className="h-full p-0.5 text-xs text-center bg-card-paper-bg/10 border-card-accent/20 resize-none"
                           placeholder={card.cardType === 'GROUP_THEME' ? t('Common.writeYourIdentityText') : ((details as CityThemeDetails).themeType === 'Mythos' ? t('ThemeCard.mysteryPlaceholder') : t('Common.writeYourIdentityText'))}
                           value={localMystery || ''}
                           onChange={(e) => setLocalMystery(e.target.value)}
                        />
                     ) : (
                        <p className="p-2 text-xs text-center whitespace-pre-wrap">{mysteryOrIdentity || `[${card.cardType === 'GROUP_THEME' ? t('Common.emptyIdentityText') : ((details as CityThemeDetails).themeType === 'Mythos' ? t('ThemeCard.noMystery') : t('Common.emptyIdentityText'))}]`}</p>
                     )}
                  </Scroller>

                  {/* Pass raw PipTracker label keys (Attention / Crack / Fade); PipTracker
                      itself resolves `PipTracker.<label>`. Passing a pre-translated
                      string here would double-translate (e.g. fr "Fissure" -> missing
                      `PipTracker.Fissure` -> raw key), which is why these are the bare
                      key suffixes, matching the other game cards. */}
                  <div className="flex justify-around items-center py-2 px-2 shrink-0 w-full border-t border-card-accent/30">
                     <PipTracker label="Attention" value={details.attention} onUpdate={(val) => handleDetailChange('attention', val)} />
                     {card.cardType === 'GROUP_THEME' ? (
                        <PipTracker label="Crack" value={(details as CityCrewDetails).crack} onUpdate={(val) => handleDetailChange('crack', val)} />
                     ) : (
                        <PipTracker label={(details as CityThemeDetails).themeType === 'Mythos' ? 'Fade' : 'Crack'} value={(details as CityThemeDetails).fadeOrCrack} onUpdate={(val) => handleDetailChange('fadeOrCrack', val)} />
                     )}
                  </div>
               </CardFooter>
            }
         </Card>
      );

      const CardBack = (
         <Card className={cn(
            isMobile ? "w-full h-full" : "w-62.5 h-150",
            "flex flex-col border-2 shadow-lg p-0 overflow-hidden gap-0",
            "bg-card-paper-bg text-card-paper-fg border-card-border",
            "relative z-0",
            cardTypeClass,
            {"h-30 shadow-none pointer-events-none border-2 border-card-border": isDrawerPreview}
         )}>
            {card.cardType === 'CHARACTER_THEME' ? (
               <CardHeaderMolecule title={(details as CityThemeDetails).themebook} type={(details as CityThemeDetails).themeType} game="CITY_OF_MIST" />
            ) : (
               <CardHeaderMolecule title={t('ThemeCard.crewThemeTitle')} />
            )}

            <CardSectionHeader title={t('Common.specialImprovements')} />

            <CardContent className="grow flex flex-col p-0 overflow-hidden min-h-0">
               <Scroller ref={improvementsScrollRef} className="grow" viewportClassName="space-y-0 p-0 overscroll-contain">
                  {details.improvements.map((imp, index) => (
                     <BlandTagItem
                        key={imp.id}
                        cardId={card.id}
                        tag={imp}
                        listName="improvements"
                        isEditing={isEditing}
                        index={index}
                     />
                  ))}
                  {isEditing && (
                     <div className="p-2 w-full">
                        <Button variant="ghost" size="sm" className="w-full border border-dashed cursor-pointer" onClick={() => actions.addBlandTag(card.id, 'improvements')}>
                           <PlusCircle className="h-4 w-4 mr-2" /> {t('Common.addImprovement')}
                        </Button>
                     </div>
                  )}
               </Scroller>
            </CardContent>
         </Card>
      );


      return (
         <CardFlipWrapper
            ref={ref}
            effectiveViewMode={effectiveViewMode}
            isDrawerPreview={isDrawerPreview ?? false}
            isBoardEmbed={isBoardEmbed}
            isSnapshot={isSnapshot}
            useVerticalStack={useVerticalStack}
            card={card}
            isRevealed={isRevealed}
            revealHandlers={revealHandlers}
            isEditing={isEditing}
            dragAttributes={dragAttributes}
            dragListeners={dragListeners}
            cardTheme={cardTypeClass}
            onExport={onExport}
            onCycleViewMode={handleCycleViewMode}
            onFlip={() => actions.flipCard(card.id)}
            onDelete={() => actions.deleteCard(card.id)}
            onEditCard={card.cardType === 'GROUP_THEME' ? undefined : onEditCard}
            cardFront={CardFront}
            cardBack={CardBack}
         />
      );
   })
);

CityThemeCard.displayName = 'CityThemeCard';
