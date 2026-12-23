/*
 * The commands a kind of document adds to the shell, as plain data: a menu can list them without loading what
 * runs them. The component side maps each capability to its handler and each icon name to its glyph.
 */

/** What a command does. Kinds share the word when the meaning is the same. */
export type WorkspaceCapability =
   | 'toggleEdit'
   | 'save'
   | 'saveAs'
   | 'exportFile'
   | 'exportPdf'
   | 'exportMarkdown'
   | 'exportAnnotations'
   | 'importFile'
   | 'importComponent'
   | 'updateFromFile'
   | 'applyAnnotations'
   | 'reset'
   | 'clear';

/** An icon by name. */
export type ContributionIcon =
   | 'download'
   | 'edit'
   | 'eraser'
   | 'eye'
   | 'fileDown'
   | 'fileUp'
   | 'highlighter'
   | 'layers'
   | 'pencil'
   | 'refresh'
   | 'save'
   | 'saveAll'
   | 'trash'
   | 'upload';

export interface WorkspaceContribution {
   /** Unique across kinds. */
   readonly id: string;
   /** Listed at most once per kind. */
   readonly capability: WorkspaceCapability;
   readonly icon: ContributionIcon;
   /** The translation key of the label. */
   readonly label: string;
   /** Position in the kind's list. A section's commands follow each other. */
   readonly order: number;
   /** The block it is drawn in. Everything in `destructive` is drawn as such. */
   readonly section: 'mode' | 'file' | 'destructive';
   /** What a toggle shows while it is off, when that differs. */
   readonly whenOff?: Pick<WorkspaceContribution, 'icon' | 'label'>;
   /** The `data-tutorial` key of its button. */
   readonly tutorialAnchor?: string;
   /** The `data-tutorial` key of the section it opens. */
   readonly sectionAnchor?: string;
}
