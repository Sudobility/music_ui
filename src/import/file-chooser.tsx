/**
 * The file chooser of an import flow: the thing that raises the platform's
 * own "choose a file" and hands back what was chosen.
 *
 * Written once on `pickFile` of `@sudobility/ui/components`: `open()` asks
 * the platform (the browser's chooser; on React Native whatever the app
 * registered with `setFileServices`), and the files come back as
 * `PickedFile`s, read with `bytes()` / `text()` on either platform.
 *
 * **A web host replaces it with a real `<input type="file">`**
 * (`setFileChooser`). `pickFile` on the web makes a throwaway, unnamed input
 * per call. The web app's import flows have always kept one input in the
 * document for as long as the flow is open, named for assistive technology
 * ("MIDI file input") and addressable by that name, which is also how its
 * end-to-end tests hand a file to the flow without an OS dialog. An input
 * element with `accept` and a `cancel` event is not something the contract
 * can state, so the element is the host's: the library asks for "a chooser
 * with this id, accept list and name" and the web app renders the input.
 * Everything around it (when it opens, what a cancel means, the dialog) is
 * shared in `FileImportModal`.
 */
import { forwardRef, useImperativeHandle, useRef } from 'react';
import type { ForwardRefExoticComponent, RefAttributes } from 'react';
import { pickFile } from '@sudobility/ui/components';
import type { PickedFile } from '@sudobility/ui/components';

export type FileChooserProps = {
  /** The element id a host that renders an element gives it. */
  id: string;
  /** As `<input type="file" accept>`: extensions and MIME types. */
  accept: string;
  /** The chooser's accessible name, e.g. "MIDI file input". */
  label: string;
  /** Refuses to open (a file is being read). */
  disabled?: boolean;
  /** The files chosen: never empty. */
  onFiles: (files: PickedFile[]) => void;
  /** The platform's chooser was dismissed without a choice. */
  onCancel: () => void;
  /** The platform's chooser could not be raised, or the choice not read. */
  onError?: (error: unknown) => void;
};

export type FileChooserHandle = {
  /** Raises the platform's chooser. Call it from a press (or its commit). */
  open: () => void;
};

export type FileChooserComponent = ForwardRefExoticComponent<
  FileChooserProps & RefAttributes<FileChooserHandle>
>;

/**
 * The chooser every platform has: nothing on screen, `pickFile` when asked.
 * A second `open()` while one is up is ignored (a second OS chooser over the
 * first is what a double press would otherwise raise).
 */
const PickFileChooser: FileChooserComponent = forwardRef<
  FileChooserHandle,
  FileChooserProps
>(function PickFileChooser(props, ref) {
  const latest = useRef(props);
  latest.current = props;
  const picking = useRef(false);

  useImperativeHandle(
    ref,
    () => ({
      open: () => {
        if (picking.current || latest.current.disabled) return;
        picking.current = true;
        pickFile({ accept: latest.current.accept })
          .then(files => {
            picking.current = false;
            if (files.length > 0) latest.current.onFiles(files);
            else latest.current.onCancel();
          })
          .catch((error: unknown) => {
            picking.current = false;
            latest.current.onError?.(error);
          });
      },
    }),
    []
  );

  return null;
});

let registered: FileChooserComponent | null = null;

/**
 * Registers the host's chooser (the web app: a real, named
 * `<input type="file">`). `null` goes back to `pickFile`. Call it at module
 * load, before anything renders, and never swap it while a flow is open.
 */
export function setFileChooser(chooser: FileChooserComponent | null): void {
  registered = chooser;
}

/** The chooser in use: the host's, or the one on `pickFile`. */
export function fileChooser(): FileChooserComponent {
  return registered ?? PickFileChooser;
}

/**
 * A picked file's bytes as an `ArrayBuffer` of exactly the file: the parsers
 * take a buffer, and a `Uint8Array` may be a window onto a larger one.
 */
export async function pickedFileBuffer(file: PickedFile): Promise<ArrayBuffer> {
  const bytes = await file.bytes();
  const { buffer, byteOffset, byteLength } = bytes;
  if (
    buffer instanceof ArrayBuffer &&
    byteOffset === 0 &&
    byteLength === buffer.byteLength
  )
    return buffer;
  const copy = new Uint8Array(byteLength);
  copy.set(bytes);
  return copy.buffer;
}
