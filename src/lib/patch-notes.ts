import { gt as isVersionGreaterThan } from 'semver';

export interface PatchNote {
  version: string;
  content: string;
}

export const patchNotes: PatchNote[] = [
   {
      version: '2.6.0',
      content: `
### ✨ Features & Changes
* **📄 Export your character sheet as a PDF :** Easily one of the most requested features, the ability to take a character sheet, and export it into a PDF anyone can read without having to import it into Campaigns of the Mist. Well, now you can ! It is possible to export your character sheet to a PDF that will lay out your character cards on a series of landscape-oriented pages, followed by the different trackers like Status Tags, Story Tags and Story Themes. It works for all three game systems from the get-go, and tries to preserve the game's look, even bringing the Otherscape essence diagram. The text is also real text and not a rasterized image, so search and selection work within the PDF. This system also includes a **printer-friendly mode**: flip one toggle when you export and every card comes out on clean white paper with dark text (but keeps the colored headers and accents), so it won't drain printer ink. Export it from the sheet's sidebar or the command palette.

* **🏷️ Tags :** There is now a full tagging system, so you can create and add tags to your different elements, and filter by those tags in your Drawer, to find specific elements more quickly. Tags are customizable with icons and colors, and the filtering system offers filtering by exclusion or inclusion ! Any element saved in the Drawer can be tagged, whether it's a Board, a board element, a Card, or a full Character. Tags also follow your exports, so you never lose your work.

* A custom scrollbar was built for the whole app for an overall more polished look. If you find any area that still has the system/browser scrollbar, please tell me !

* **The Drawer feels a lot smoother.**
  * Reordering now shows a single clean insertion line where the item will land, instead of shuffling every other card around as you drag.
  * Rich item previews fade in gently as they load, rather than popping into place.
  * Folder child-counts and previews no longer make rows jump around while they resolve and instead reserve their place from the beginning.
  * Long folder paths in the breadcrumb now scroll sideways instead of being truncated.
  * Creating and deleting items in the Drawer is now animated.

* **Element windows :** You can now, on Desktop only, open any element in its own isolated element viewer and editor. This means you no longer have to create a temporary Character Sheet if you want to quickly modify a Theme Card you had saved in your Drawer.
  * **From the Drawer.** Right-click an item and choose Open in window. It opens locked, so you can read it, flip it, and roll on it without changing the saved item itself. If you want to modify it, you can unlock the view by clicking the padlock, and a banner will remind you that you currently have ongoing edits. You can also make a working copy to branch it into a new Drawer item. If the item changes elsewhere you get an Updated chip, and if it is deleted the window stays as a read-only "Source removed" copy you can save or close.
  * **From your sheet.** Hover a card, tracker, or journal and use Pop out. The window directly mirrors the live element: edit it there and the sheet changes in sync, with the same autosave and the same undo. The pencil shows the edit fields, as in the sheet's edit mode.
  * **From a board.** Select a card, tracker, journal, or roll table on a board and press Open in window. Similarly, any edits there will also happen on the Board, and be added to the undo history.
  * **From links.** Clicking a link to one of these elements in a note, a PDF comment, or the Navigator now opens it in a window beside where you clicked, instead of only jumping to the Drawer. Alt-click a link to find it in the Drawer as before.
  * **Command palette.** A new Windows group opens any element in a window, pops out a card from your sheet, opens the selected board item, focuses an open window, or closes them all.
  * **Tidy by default.** Up to five windows stay open; opening another closes the oldest, with a Reopen button. Opening the same element again brings its window forward with a quick ring. Ctrl+Z acts on the window you are in, never on the tab behind it. Closing a sheet or board tab closes its windows with a note saying how many, and a Reopen button if you keep the tab.
  
* **Titles now look fancier :** Screens, dialogs and character names now carry a serif title. All of the app's fonts now ship with it, so they work offline from your first visit.
* **Added some fancy mist around the place :** Empty folders and empty screens now rest on a low bank of mist, and the waves on the home page drift more softly. They hold still if your device asks for reduced motion.
* **Calmer buttons.** Each screen now makes its main action stand out and keeps the rest quiet. The sidebar is a plain list instead of a column of solid buttons, and anything that would lose work is in red text you can read in every theme.
* **Board: stylable connection pins.** Connections between board elements can now carry custom pin styles, with proper connection geometry.
* **Board portals can show their tags.** A portal element on a board can now display the tags of whatever it points to.
* **Your data now asks to stick around.** The app requests *persistent storage* from your browser, so your characters, boards, and notes are far less likely to be cleared out when your device runs low on space. Settings -> Data & storage shows whether it's active.

### 🐛 Bugfixes
* Fixed the main menu no longer scrolling, which cut off the last workspace cards on shorter screens.
* Fixed the workspace tabs floating slightly above the tab strip's bottom edge, so they sit seated on it again.
* Fixed full app backups restoring pictures with no image data. Backups now embed the image bytes, so a restore on a fresh device brings your pictures with it. (PDFs stay out of backups by design, so you still have to re-point them after importing.)
* Fixed restoring a backup removing the PDFs already on your device. They now stay, and any PDF whose file is not there asks you for it. Settings also says plainly that backups do not include PDF files.
* Fixed the "Reclaim space" button giving no visible feedback when there was nothing to free. It now confirms clearly either way.
* Fixed board image elements losing their stylization when the image source was swapped.
* Fixed exported loadout themes and post-its having "undefined" in their file name, and loadout themes showing a code name instead of their type in the Drawer.
`,
   },
   {
      version: '2.5.1',
      content: `
This is just a small bugfix patch, thanks to everyone for the bug reports !

### 🔧 Changes
* When a newer version of the app is open in another tab, older tabs now stop and ask you to reload, so they can't overwrite your data.
* Importing a file or a backup made with a newer version of the app now tells you so, and leaves your data untouched, instead of importing it halfway.

### 🐛 Bugfixes
* Fixed saving a character to the Drawer on mobile, which either did nothing or said the linked Drawer item was missing, and never saved anything. If one of your characters was stuck like this, just save it again.
* Fixed "Save & Close" on mobile not saving a character whose Drawer copy was missing.
* Fixed unsaved changes being forgotten after reloading the page. Closing the tab afterwards would discard them without asking.
* Fixed closing a tab from the command palette discarding unsaved changes without asking.
* Fixed dropping a Board or a Note from the Drawer onto the tab bar overwriting its unsaved changes when it was already open.
`,
   },
   {
      version: '2.5.0',
      content: `
This one has been in progress for a while, I've been trying to find the best way to integrate PDFs inside the app and shopped around for modules for a while. Redeveloping my own library would've been possibly, but would've taken way too long. I ultimately decided to use pdf.js, since it's clean, permissive, and pretty powerful. So now that it works, here it is !
I've released quite a lot of things in a row that were just "in progress" features. Expect a slow down starting now, my backlog of started features is almost empty and has only very small polish left so I'm going to start hitting my roadmap again. I've started looking into exporting character sheets as a PDF, so look forward to it !

Without further ado, the patch notes.

### ✨ Features
* **📄 PDF Workspace**: PDFs can now be imported into Campaigns of the Mist, and opened into a full PDF reader workspace with integration all across the app.
  * **Full PDF reader**: A continuous PDF reader you can scroll through the pages in, with pages that render *as you scroll*, rather than all immediately at once. Stress tested with the LitM Core Book !
  * **A PDF navigation panel**: A full panel with an outline to access every section the PDF explicitly declares, and a quick to scroll through pages list with thumbnails to find what you need at a glance.
  * **Portals compatibility**: You can link to a specific page of a PDF in any portal in the app, whether it's on Boards or Notes.
  * **Annotations**: You can markup your PDF with highlights, comments and scribbles, your annotations are exportable on their own.
  * **Respectful of Licensing**: CotM will not include the PDFs in full exports that reference them. Instead, a new system allows you to repair broken portals by re-pointing them at any element in *your* app. Exports *will* include annotations, and they will be applied on the newly selected PDF. You can, though, if you lose your PDF, re-download it standalone from CotM if you had it saved in your Drawer.
* Every workspace now has, if it is saved to the Drawer, a "Find in Drawer" button in the sidebar menu, which will navigate to the workspace's entry in the Drawer. No more needing to remember where it was !

### 🔧 Changes
* The main menu has gotten a glow-up ! The lone logo has been replaced with a clean, vector-art banner, and the mist waves in the background should pop out more than they used to.
* The drawer has also gotten a glow-up ! Rich item previews now display as much richer cards within the drawer. This was long overdue, as the original design was thought for character sheet components only, since we now have a lot more, I thought it was only right to rethink it a bit.
* The workspace type selection cards have been redesigned to be more evocative of what they represent, the board looks like a board, the note looks like a note, and the new PDF looks like a stack of paper !
* The loading indicators across the app have been changed to be a much prettier bespoke loading animation.
* Folders and Items in the Drawer are now right-clickable to open the "..." context menu.

### 🐛 Bugfixes
* Fixed the text caret in the Notes being about one line too high above the placeholder when the Note was empty.
`,
   },
   {
      version: '2.4.0',
      content: `
### ✨ Features
* **Drawing Transform tool**: A new tool in Drawing mode on the board lets you select, move, and transform individual strokes of a drawing. The following actions are now possible :
  * Moving, Scaling, Rotating, Skewing and Flipping individual strokes.
  * Recoloring, changing the brush size, the brush type, and toggling fill on shapes.
  * Deleting, duplicating and reordering strokes within the layer.

* It is now possible to resize the header of a Zone element on a Board. No more super-tiny zone headers.

### 🔧 Changes
* It is now possible to define an opacity for the pen when freehand drawing on a board. Careful: The Highlighter's transparency will not be ignored. Both opacities will compose into a final opacity.
* Switching to drawing mode on the board now clears the current selection so the former selection box doesn't clutter the canvas.

### 🐛 Bugfixes
* Fixed the "load character in sheet" option in drawer item context menus making its way into a folder's context menu too instead of being properly cleaned out.
* Fixed dice rolls being lost if the dice panel was closed before the animation finished.
* Fixed dice tray modifications being undone after a roll if they were made during one.
* Fixed the warning "cannot drop here" overlay showing incorrect information after spring-navigating to a different character during a drag.
* Fixed drag and dropping from one character sheet to another using spring-navigation doing nothing. Now if the games match it imports a copy.
* Fixed LitM "Hero Card" and Otherscape Theme Card having a hardcoded color for some elements instead of properly using card palette (custom or not) colors.
* Fixed using the scroll wheel over a board's layers panel zooming in and out of the board instead of correctly scrolling the panel's list.
* Fixed the text element font size selector on a board not working because the click would be hijacked by the board's canvas.
* Fixed board image elements' border color, width, and radius not updating live while changing them.
* Fixed board zones' selection toolbar being slightly offset under the tab strip when the zone is out of bounds.
`,
   },
   {
      version: '2.3.1',
      content: `
### 🔧 Changes
* Made it so snap helpers can also be used while resizing

### 🐛 Bugfixes
* Fixed clicking somewhere in the challenge edit modal on a Board closing the modal
`,
   },
   {
      version: '2.3.0',
      content: `
### ✨ Features
* **Boards**:
  * **Element Rotation**: The board now permits rotation for the following elements:
    * Post-it note
    * Image
    * Text
    * Drawing layer
  * **Rich image styling**: Image elements on the board can now be styled with stencils, frames, filters, and you can even manually adjust saturation, contrast or brightness. The app features 8 default stencils, but any image with transparency, or SVG, can be uploaded to your stencil library and used on an image element.
  * **Connections got upgraded**: Connections now have path types (Orthogonal, Straight, Curved, Bézier), and the toolbar was rebuilt to be more intuitive. You can now add a label to connections, and add an arrow not just in the middle but also at the start or end of the connection.
  * **Colorable grid and background**: You can now color a board's background. I also experimented with two textures you can apply to the board, a fiber-y "linen" texture, and a grainy "paper" texture. Grids are now colorable too.

* **First shot at 📱 tablet support**: I've added an interactivity layer for touch controls on a tablet. The desktop UI is preserved, but some buttons will be made bigger and easier to reach, and new touch controls have been added. I've definitely missed some stuff, so as usual, please report any issues ! So far, the app is meant to be used in Landscape mode for tablets.

### 🐛 Bugfixes
* Fixed changing a board element's color by dragging in the color picker accidentally **moving the element** across the board (and the picker sliding away with it, so you couldn't finish choosing).
* Fixed the board selection toolbar (single and multi-select) sliding off the bottom edge of the viewport when the selection sat near the bottom.
* Fixed workspace tabs ignoring a custom theme's corner roundness.
`,
   },
   {
      version: '2.2.0',
      content: `
### ✨ Features
* **Custom Game Cards Palettes**: A new section in the settings menu, right under Appearance, now lets you modify the color palettes of individual card types from individual games so they suit your tastes better. Just like app themes, these can be exported and imported to share amongst yourselves. 
* **Roll Tables**: A new Rich Element has been added to Boards : Roll tables ! You can now write a list of outcomes along with their weights, and the roll table lets you roll to pick an outcome.
* **Board Alignment Utilities**: Boards now feature two ways to better line things up. An active snapping helper if you keep SHIFT pressed while dragging something, that will snap it to nearby edges and centers, and help you replicate nearby margins, and a quick alignment button in the selection toolbar to help you align every item in a selection vertically and horizontally.

### 🔧 Changes
* The Board Name input now renders *under* the selection toolbar on the Board.
`,
   },
   {
      version: '2.1.0',
      content: `
### ✨ Features
* **Notes on mobile**: The live-preview markdown editor is now fully usable on mobile. A keyboard-docked formatting bar, tables you build and edit from a slide-up menu, tap-to-edit covers and inline images with presets, and links you can follow, insert and edit. This is a pretty big feature with a lot of UX challenges, please don't hesitate to send feedback.
* **Workspaces and tabs on mobile**: You can now keep several characters and notes open at once and switch between them from a side panel on mobile, with no reload necessary. Each tab has its own close button.
* **Journals on mobile**: The paged, bookmarked notebooks from 2.0 character sheets now work on your phone, right in your card list, with proper adaptations for mobile to feel natural.

### 🐛 Bugfixes
* Fixed a handful of missing labels that showed up as raw code references instead of the proper text.
`,
   },
   {
      version: '2.0.1',
      content: `
### 🔧 Changes
* Edit mode is now a toggle on the character sheet's tab bar on mobile, instead of being tucked away in the toolbelt.
* Undo and Redo no longer close the mobile toolbelt, so you can use them several times in a row.
* On mobile, "Unload Character" is now "Close Sheet". It warns before discarding unsaved changes and offers to save first.
* The image cropper no longer rejects small or awkwardly-shaped images. It warns that a small crop may look soft, but lets you use it.

### 🐛 Bugfixes
* Fixed editing two fields in a row on a theme card (a main tag, then the quest / mystery / identity) sometimes wiping the first one because of debounce concurrency.
* Fixed multi-selections on boards only being movable by the toolbar's grab handle. You can now drag the whole group by any selected element.
* Fixed dragging a board element by an image on it starting a browser image-drag instead of moving the element.
* Fixed selection toolbars getting cut off at the edges of the board, near the sidebar and drawer.
* Fixed the multi-selection toolbar drifting off-screen when panning.
* Fixed reordering a journal's pages also dragging the journal across the board.
* Fixed "Add to character" showing in the mobile drawer for items that can't be added to a character.
`,
   },
   {
      version: '2.0.0',
      content: `
## 🎉 Campaigns of the Mist
*Alright, this is the big one.*

### Characters of the Mist is now Campaigns of the Mist.

When I started this, it was a character sheet app for me and my group to test drive the Tinderbox demo for Legend in the Mist. That was the whole idea, a nice home for your 4 theme cards, your tags, your statuses. But over time, it has become a lot more.
It first became a fully modular character sheet, with reorderable cards, and infinitely many, along with a complete file system to save your components, and the ability to import and export them.
Then it became a mobile app you could bring anywhere.

But now, I felt that "Characters of the Mist" wasn't doing justice to what it has become the past months. While I was developing the Mobile version, I kept branching off and brainstorming some cool new stuff I thought about. I also looked into neat ways to answer some requests, like the ability to have more than one character open at once.
Before I realized it, the Mobile update had taken a LOT more time to come out than I initially anticipated. So I shelved my "work in progress" stuff for a while, and focused on finishing that so I could bring you CotM on mobile phones.

And now, I'm bringing you a lot more. It isn't a simple Character Sheet anymore, it's a whole workspace for your game.
I'm very proud of what it has become, not because it's incredibly popular, but because **I** made it from a dumb little idea that grew to ever bigger proportions as I kept throwing some clay at it and working its shape.

It's still me, Altervayne, all alone.
And it's still free, open-source, and available everywhere.

But this time, it's bigger.

So thank *you* for being here, and using this dumb little app of mine. I hope it made your game a little bit simpler to run or play.

Alright, enough me being emotional. You want to read about what's new, don't you ? Well, here you go !


### 📱 One thing first, about Mobile
Almost everything below is **desktop-first, for now**. Mobile still does everything it did before, but Boards, Workspaces, the Notes editor and a good chunk of the rest didn't make the jump *yet*. At this point, if you've read some of my messages online, you know I don't want to rush things *just to get them out*, because the quality suffers from it, massively. Some features will come to mobile. I just can't promise when.

### 🎨 Custom Themes
Now you can truly make the app *yours*. I had always planned for this to be a thing, and the preset themes were the precursor to that. But now, you actually *can* create a custom theme. You can define every color, and there's even a theme generator from a set of colors you define yourself.

### 🗂️ Workspaces
Following a lot of requests, the app no longer is just *one* place at a time. I completely understand the premise. It's easier to have several characters open at once for GMs or solo players. Well, now you *can*. The app now features a full tabs system, with a tab strip, and a theoretically unlimited amount of simultaneous open tabs. Just... don't overdo it. I wouldn't want your RAM to collapse into a black hole.

### 🗺️ Boards
This is the big one *inside* the big one, and honestly the part I had the most fun making. A **Board** is a freeform, infinite canvas where you can drop... well, almost anything. Live card and tracker embeds, references to your characters, notes, post-its, journals, images, dice trays, zones to group things together, portals to jump around, freehand drawings, connections drawn between items, and Challenge Cards. All the stuff you usually keep juggling in your head while you run a game, a map, a web of who-knows-who, a wall of clues, your session prep, it finally has somewhere to live outside of it.

### 📝 Notes
Every game ends up needing a place for words, so here's yours. **Notes** are full markdown documents, but with a live-preview editor that formats as you type, so there's none of that clunky write-then-preview back-and-forth. You can link notes to each other, and to other corners of the app, using portals. And if you drop a status or a tag into your text as a mention, it turns into a clickable pill. Lore, session recaps, that NPC you improvised and now desperately need to remember, or just thinking out loud, it's all fair game.

### 🧭 The Navigator
Once your campaign starts sprawling across a handful of boards and notes, keeping track of what links to what gets... let's call it *interesting*. So I built the **Navigator**. It traces every portal across the whole app into one hierarchical map, following each connection both ways, forward *and* backward, so you can see exactly how your project holds together. Every board, note, and portal between them, laid out as a single tree you can walk and jump straight through. Drop a portal on a board or a link in a note, and it slots right into the graph. Scope it down to just the workspace you're in, or open it up to the whole project at once.

### ⚔️ Challenge Cards
The natural next step to implementing the Mist Engine properly was, of course, Challenge Cards. So here they are ! You can create one for any of the three games, it can have a proper image to represent it, and it comes with all the bells and whistles.

### 🖼️ Images on Character Sheets
You can now give your characters a face ! Add an image into a Portrait card, crop it directly within the app, and resize it on your sheet with a simple drag of the corner handle. Hopefully this will make it feel more alive !

### 🎲 The Dice Tray
And of course, dice. What's a TTRPG tool without a few dice ? The **Dice Tray** is a new element that follows you no matter which workspace you're in. Open it from the Sidebar, and then pile on as many dice as you want, throw in custom-sided ones, tack on modifiers and penalty dice, or just type something like \`2d6+3\` and let it build the pool for you. It remembers your past rolls too, so if you had a setup you liked, you can bring it right back. And it also lives as a Board element, for when you'd rather leave it out on the table for everyone to see. I know Mist Engine only needs 2d6 rolls, but when I started building it, I knew I had to just go all the way. Who doesn't love a roll table ?

### 🎓 A Brand New Tutorial
With this much new stuff to explore, the old tutorial just wasn't going to cut it, so I rebuilt the whole onboarding and tutorial system from the ground up. It now runs on its own seeded demo content, in an isolated space, so it will **never touch your real data** while it shows you around. And it lives in a new Learn section, which means you can replay any lesson whenever you feel like it, not just once on your very first day.

### 🧰 Also in the box
A handful of smaller things I tucked in along the way:
* **One unified Settings menu**: App Settings, About, and Patch Notes all live under one roof now, with the tutorials nestled into that Learn section.
* **Full backups**: you can export a single file holding *all* your data (characters, boards, notes, drawer, settings) and restore it anywhere. Your safety net, just in case.
* **In-app announcements**: I can now drop a short notice at the top of the app whenever there's something you should know.
* **Under the hood**: your data moved to a sturdier storage engine, so it can carry everything above without breaking a sweat.
* **Custom Markdown tokens**: Wrap your statuses or story tags in any markdown-capable space in the app with these bad boys "{}", and you get a *clickable* tracker pill that creates it in your current workspace.

### 💬 So what's next?
A serious look into PDF exports. It's a commonly requested feature, but it's also one of the more... *tedious*, to get right.
I'll also look into bringing some of the new features to mobile devices.

Thank you, again, for sticking around long enough to watch a silly little character sheet grow into a whole campaign. Now go make something with it.
`
   },
   {
      version: '1.3.1',
      content: `
### 🐛 Bugfixes
* Added missing localization keys for update prompt in French.
* Allowed scroll in onboarding screen on mobile for smaller screens.
* Fixed Edit Theme action in mobile toolbelt not working.
* Fixed custom themebooks not working on mobile.
`
   },
   {
      version: '1.3.0',
      content: `
### ✨ The Mobile Update!
As per requested, Mobile compatibility is here! Characters of the Mist can now be opened on a mobile device with a specially made mobile UI!
Please keep in mind I am absolutely not used to mobile UIs. I tried my best to make something intuitive and pleasant to use, but feeback is always welcome.
There may be unexpected bugs, I didn't get the opportunity to test this on a lot of screen sizes. Don't hesitate to hit up the Tools of the Mist discord !
For the best experience, please install Characters of the Mist as a Progressive Web App on your device using a browser that supports this feature.

**Here's what's in it:**
* **Two navigation modes**: pick what feels best in Settings. Bottom tabs gives you a familiar Sheet / Drawer / Menu bar at the bottom. FAB mode replaces it with a single corner button that expands into the same options, leaving more room for content.
* **Handedness setting**: also in Settings. Choose left or right, and every floating control (the navigation button, the toolbelt, the row grips, the card reorder button) mirrors itself to your thumb side.
* **The Toolbelt**: a thumb-zone action ring summoned by a wrench button. It collects every contextual action: undo/redo, edit mode, save, add cards or trackers, and per-item actions once you select something (delete, flip, export, save to drawer...). The button closest to your thumb is slightly larger as you scroll, so the action you're aiming at is easier to hit.
* **Cards on mobile**: swipe left or right anywhere on a card to flip between them. A navigation bar below has prev/next, flip and reorder buttons, plus dots to show where you are in the stack.
* **Drag to reorder**: drag the grip handle on a drawer item or on a tracker (in edit mode) to move it. For cards, there's a dedicated reorder view (the reorder button in the card navigation bar, or in the Toolbelt) where each card gets a grip handle on the side.
* **Long-press menus**: long-press a drawer item or folder to bring up rename / move / duplicate / delete (the overflow button on each row is always there as a fallback). Long-press a tracker on the sheet to "select" it, and the Toolbelt's actions will then target it specifically.
* **Mobile drawer**: the full drawer with its own undo/redo, view-mode toggle, file import and folder organization, all sized for touch.
* **Gesture tips and haptics**: little one-time hints show up the first time you can use a gesture (can be toggled off in Settings). On supported devices, short vibration cues confirm long-presses, mode changes and so on.

### 🔧 Changes
* "Unload Character" button is now at the bottom of the sidebar, and is called "Return to Menu". The effect is the same, it will completely unload your character from memory. Make sure you saved your character to the drawer beforehand! Hopefully this makes it less ambiguous.
* Tags on the back of character cards (Merc Card (Special) / Hero Card (Backpack) / Rift Card (Nemesis)) are now selectable/burnable.

### 🐛 Bugfixes
* "Save Character As" now properly saves to currently open Drawer folder instead of root.

### Other fixes
As reported, it's LEGEND in the Mist, and not LEGENDS in the Mist. Sorry about that! The text has been adjusted across the app.

`
   },
   {
      version: '1.2.1',
      content: `
### 🔧 Changes
The drop zone for items in the drawer has now been expanded to always take, at minimum, the full available height. It expands with items as they're added. No longer will you have to look for the drop zone before letting go of an item.
\nThe drawer's drop zone will now also look much more vibrant and distinct from the background, instead of the very light color used before.

### 🐛 Bugfixes
Found and fixed a few missing localized strings across the app.
Fixed Character Name inputs in Character Card and Page Header not updating each other.
`
   },
   {
      version: '1.2.0',
      content: `
### Another big one, back to back!
Not as long awaited, but a big milestone for me and for any future adjustment or addition.

### ✨ **New !**
**PWA support**: Characters of the Mist can now be installed as a PWA on compatible browser. PWAs (Progressive Web Apps) are web application that behave almost like native applications. You can now have a shortcut for Characters of the Mist on your computer, it can run in its own window, and... it can work offline!

### 🔧 Changes
Completely migrated Characters of the Mist to a new framework to facilitate offline capabilities. This means there could be a few issues I missed. Don't hesitate to report them on the discord!

### What's next ?
The migration was quite intense, but it was worth it. I took that opportunity to refactor quite a lot of things and make the code easier to maintain. Since Otherscape and City of Mist are integrated, Offline works, and some of the requested features have been implemented, I will now seriously look into mobile compatibility.
\nPlease keep in mind that I make no promises. I will seriously look into it, and how I can make it happen. But I greatly value user experience. If I can't find a user friendly way to do it, it'll have to wait.
\nAs usual, please ask for features you'd like to see in the app on the discord! I listen, even though I can be quiet at times.
`
   },
   {
      version: '1.1.0',
      content: `
### A Big One !
This is THE long awaited update.

### **⚠️ Important!**
* App's version of NextJS updated to get the latest security fixes which properly patches a serious security problem found in React Server Components.

### ✨ **The Long Awaited...**
* **City of Mist support !!!**: City of Mist support has been added to Characters of the Mist, along with all the themes available within the free demo!
* **Metro:Otherscape support !!!**: Metro:Otherscape support has been added to Characters of the Mist, along with all the themes available within the free demo!
* *Note for users of the legacy version*: The migration tool available in Settings can be used to migrate your legacy character sheets to the new app effortlessly.
* The app now features a **Main Menu**, which allows you to pick a game system to create a new character in. You can still drop character files from your file explorer or from the drawer to load them!

### 🐛 Bugfixes
* Fixed some stutterings and inconsistencies with card hitboxes.

### 🔧 Changes
* Characters now have persistence in the Drawer. There are now two buttons to save, "Save Character" and "Save Character As...". The "Save As" feature prompts you for a new file name within the drawer, while the "Save" overwrites the original drawer file.
* As requested, the Drawer now has a button in its header to close it.
* Adjusted Legend in the Mist Light mode color palette for a more "Wood and Stone" feel.

### So what's next ?
As always, please do not hesitate to send feature requests and bug reports on the Tools of the Mist server, even if I work slowly due to lack of time, I read them, and I try my best to implement them!
The next feature that will come to Characters of the Mist is offline app capabilities. You will be able to install Characters of the Mist as a PWA (Progressive Web App), which will act like a regular app and will keep working even if you're not online.
`
   },
   {
      version: '1.0.4',
      content: `
### I have been informed that there were new Demo themebooks!
So I made sure they were in the app.

### 🐛 Bugfixes
* Theme **type** translations wouldn't show up in card creation window and command palette.

### 🔧 Changes
* Default available themebooks have been changed to match the latest demo content.
`
   },
   {
      version: '1.0.3',
      content: `
### This one is a very small bugfix!
Small, but necessary.

### 🐛 Bugfixes
* Card creation window wouldn't always allow for a custom themebook.
`
   },
   {
      version: '1.0.2',
      content: `
### Small patch with a few features
This patch adds a couple of suggested features.

### **⚠️ Important!**
**This patch is the first that requires data harmonization**.

To make story themes possible, a slight modification to the data structure of characters was necessary. This is **a breaking change**, however, I set up a data harmonization system that will check if your data is in need of an update, and do it automatically.

This is the first opportunity I have to test this utility. If the app crashes for you, **DO NOT PANIC**, your data is safe as long as you don't clear your browser data or cache. Simply shoot me a message on Discord and we'll fix it together.

Everything should work fine, as far as I've tested before deploying this change. But since it's the first time this utility is used in the full, public app, unexpected things can happen.

### ✨ Features
* **Negative Story Tags**: You can now mark a story tag as *negative*, it will visually render like a weakness tag, serving as a visual indicator.
* **Story Themes**: You can now *evolve* a story tag into a story theme, and you can add any number of power or weakness tags to that story theme. You can, of course, *devolve* a story theme into a tag, as well.

### 🔧 Changes
* **Adjusted Themes**: There is now a very slight luminance difference on some of the background colors to add a bit more depth to the general UI. This change was brought to both the neutral and LitM palettes.
* **Updated Tutorial**: The tutorial now mentions Story Themes and how to create them.

`
   },
   {
      version: '1.0.1',
      content: `
### Nothing too exciting here
This is mainly a patch adding a small requested feature I found particularly interesting, and fixing a few UI bugs I dug up.

### ✨ Features
* **Card-specific view-mode**: You can now change a card's view mode from Side-by-Side, Flip, or having it follow your global preferences.
* **Theme Types now display as icons**: Because honestly, it's cute, and I think it looks nicer. They have a tooltip now so you know exactly what the icon means.
* **Localized themebook names**: Because our non-english peers deserve to know what those themebooks mean, too.
* **Trackers can now be locked in edit mode**: Following another request, you can now globally lock trackers in edit mode from your app settings. (This means the "Add" button for statuses and story tags will always be visible, they will always be deletable, and their name will always be editable.)

### 🐛 Bugfixes
* Command Palette's Create Card action did not properly assign chosen Main Tag name. Whoops.
* Incorrect colors on the tracking button for a card's main tag.
* The tracking button on tags was hard to notice when enabled, fixed with a new icon, and with tag underlining for good measure.
* Some texts weren't properly aligned in the French locale, because of erroneously set alignment properties.
`
   },
   {
      version: '1.0.0',
      content: `
### 🎉 Version 1.0.0 - The Proper Release!
This is the official launch of the new **Characters of the Mist** application! This version is a complete rewrite of the legacy alpha, built from the ground up with a modern, scalable, and privacy-first architecture. All your data is saved directly in your browser, ensuring complete privacy and offline capability.

### ✨ Key Features & Additions
* **The Drawer**: A complete file system for your characters and components. It features full CRUD functionality, nested folders, and robust drag-and-drop for organization.
* **Full Drag & Drop**: A highly requested feature is here! Reorder cards and trackers on your sheet, move items in the Drawer, or load a character by dragging their sheet from the Drawer onto the main play area.
* **Command Palette**: For the power users, press \`Ctrl+K\` to summon a powerful command palette that lets you do almost anything without touching your mouse.
* **Localization**: The application is now available in English and French from day one, with a system in place for community contributions. The entire tutorial is also fully localized.
* **Data Migration Tool**: A built-in tool helps you seamlessly migrate character sheets from the old alpha version of the app to the new format.
* **Interactive Guided Tutorial**: A new guided tour explains all the major features of the application to new users.

### 🔧 Architectural & Quality of Life Improvements
* **Modern Tech Stack**: The app is built with Next.js (App Router), TypeScript, Tailwind CSS, and Shadcn/UI for a fast, reliable, and maintainable codebase.
* **Robust State Management**: State is managed with Zustand, featuring automatic persistence to local storage and a powerful, context-aware Undo/Redo system (\`Ctrl+Z\`) for both the character sheet and the Drawer.
* **Polymorphic Card System**: The data structure is now more flexible, allowing for different types of cards (like Theme Cards and Character Cards) to coexist in a single, reorderable list.
* **Dynamic Layout**: The character sheet is no longer fixed. You can add as many cards and trackers as you need.
* **New UI & Theming**: The interface has been completely redesigned with multiple color themes and a light/dark mode toggle.
`
   }
];

/** The newest release with patch notes. The array is authored newest-first, but resolve by semver so order can't betray us. */
export const latestPatchNotesVersion: string = patchNotes.reduce(
   (newest, note) => (isVersionGreaterThan(note.version, newest) ? note.version : newest),
   patchNotes[0]?.version ?? '0.0.0',
);

/** Whether a genuinely newer release exists than the one the user last opened What's-new for (drives the New! dot). */
export function hasUnreadPatchNotes(lastReadVersion: string): boolean {
   return isVersionGreaterThan(latestPatchNotesVersion, lastReadVersion);
}