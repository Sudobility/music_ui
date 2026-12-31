/**
 * The web host's file chooser, as `music_app` registers it
 * (`setFileChooser(WebFileChooser)` in its `src/config/musicUiServices.tsx`
 * is the same code): a real `<input type="file">` that stays in the document
 * while an import flow is open, named for assistive technology and for the
 * end-to-end tests that hand it a file. The library holds no DOM code; its
 * tests register this so the import flows run as they do in the web app.
 */
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { ChangeEvent } from 'react';
import type { PickedFile } from '@sudobility/ui/components';
import type {
  FileChooserComponent,
  FileChooserHandle,
  FileChooserProps,
} from '../src/import/file-chooser';

/** A picked file that still carries the browser's own `File` (for an upload). */
export type WebPickedFile = PickedFile & { readonly file: File };

export function webPickedFile(file: File): WebPickedFile {
  return {
    name: file.name,
    mime: file.type,
    size: file.size,
    file,
    bytes: async () => new Uint8Array(await file.arrayBuffer()),
    text: () => file.text(),
  };
}

export const WebFileChooser: FileChooserComponent = forwardRef<
  FileChooserHandle,
  FileChooserProps
>(function WebFileChooser(
  { id, accept, label, disabled, onFiles, onCancel },
  ref
) {
  const input = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => ({ open: () => input.current?.click() }), []);

  // The browser's `cancel` event (Chrome 113+, Firefox 106+, Safari 16.4+):
  // the chooser was dismissed without a choice. React has no prop for it.
  const cancel = useRef(onCancel);
  cancel.current = onCancel;
  useEffect(() => {
    const element = input.current;
    if (!element) return;
    const handleCancel = (): void => cancel.current();
    element.addEventListener('cancel', handleCancel);
    return () => element.removeEventListener('cancel', handleCancel);
  }, []);

  const handleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const files = Array.from(event.target.files ?? []);
    // Cleared so picking the *same* file again still fires a change event,
    // which is what happens after a failed read, when retrying the same file
    // is the obvious thing to try.
    event.target.value = '';
    if (files.length > 0) onFiles(files.map(webPickedFile));
  };

  return (
    <input
      ref={input}
      id={id}
      type='file'
      accept={accept}
      className='sr-only'
      aria-label={label}
      disabled={disabled}
      onChange={handleChange}
    />
  );
});
