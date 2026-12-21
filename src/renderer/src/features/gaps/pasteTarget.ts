// pasteTarget.ts — where a paste landed and what picture it carries, for the three picture intakes (the Gaps tab's
// window-wide paste, a row's own paste box, the Inventory tab's Currencies). Its own module with no imports, so
// PasteZone.tsx can use it without importing pictureIntake.ts, which imports PasteZone through SpellShot.

/** A text box: a paste there is the player's typing, unless the intake's own rule says otherwise. */
export const typingIn = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA'].includes(t.tagName))

/** The first picture file a paste or drop carries, or null. */
export function imageFile(data: DataTransfer | null): File | null {
  const item = [...(data?.items ?? [])].find((i) => i.kind === 'file' && i.type.startsWith('image/'))
  return item?.getAsFile() ?? [...(data?.files ?? [])].find((f) => f.type.startsWith('image/')) ?? null
}
