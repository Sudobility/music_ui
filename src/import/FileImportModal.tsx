/**
 * The one file-import modal, shared by every import on the Projects screen,
 * on the web and on React Native.
 *
 * **Opens the platform's chooser directly.** Choosing a format used to land
 * on a screen that only explained the format and offered a "Choose file…"
 * button: a second press standing between the choice and the chooser, paid
 * on every import. The chooser (`./file-chooser`) is now opened the moment
 * this opens, and the visible dialog (title, description, footer) stays off
 * screen until there is something to show it for: a file read, a busy line,
 * or an error. Dismissing the chooser without choosing a file closes the
 * whole thing; nothing here has ever been shown for that to dismiss.
 *
 * The chooser is rendered *outside* `FormModal`'s children, as a sibling,
 * because it has to exist the instant `open` becomes true, before there is
 * any content, which is exactly when `FormModal` itself is not yet shown.
 * On the web the host's chooser is a real, named `<input type="file">` that
 * stays in the document for as long as the flow is open (see
 * `./file-chooser` for why that element is the host's); on React Native it
 * draws nothing and asks the app's registered picker.
 *
 * What it standardises once a file exists: the chooser's button (showing the
 * chosen file's name, pressing it picks again), a sentence saying what the
 * import produces, a busy line while the file is read, an error line when it
 * cannot be, and the footer. Anything format-specific (a track table, a
 * detected tempo) comes in as `children` below all that, so each import
 * stays as rich as it needs to be.
 *
 * The file handed up is a `PickedFile` (`name`, `size`, `bytes()`,
 * `text()`), the same on both platforms.
 */
import { useId, useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import {
  Box,
  Button,
  FormModal,
  Spinner,
  Text,
} from '@sudobility/ui/components';
import type { PickedFile } from '@sudobility/ui/components';
import { IS_WEB, Region } from '../controls';
import { useT } from '../host';
import { fileChooser } from './file-chooser';
import type { FileChooserHandle } from './file-chooser';

export type FileImportModalProps = {
  open: boolean;
  /** e.g. "Import MIDI". Owned by `FormModal`, which also names the dialog. */
  title: string;
  /** One or two sentences on what this import produces. */
  description?: ReactNode;
  /** As `<input type="file" accept>`: the extensions and MIME types this import can read. */
  accept: string;
  /**
   * What to call the file in the chooser and in the input's accessible name,
   * e.g. "MIDI file". Kept separate from `title` so the button reads
   * "Choose MIDI file…" rather than "Choose Import MIDI…".
   */
  fileKind: string;
  /** The chosen file's name, shown on the chooser once one is picked. */
  fileName?: string | null;
  /** The file chosen, to be read with `bytes()` / `text()`. */
  onFile: (file: PickedFile) => void;
  /**
   * The platform's chooser could not be raised, or its choice not read (a
   * React Native picker can fail; the browser's cannot). The flow closes
   * itself if nothing was on screen yet; this is where the host says why.
   */
  onPickError?: (error: unknown) => void;
  /** True while the file is being read or analysed. */
  busy?: boolean;
  /** What the busy line says, e.g. "Listening to the recording…". */
  busyLabel?: string;
  /**
   * How far the work has got, 0..1 — optional, and only worth passing when the
   * number is real.
   *
   * With it the busy line becomes a determinate bar; without it, the spinner
   * alone. That split is deliberate: a bar that cannot move (because the work
   * blocks the thread, or because nothing is counting) is worse than a spinner,
   * since it invites the reader to estimate a finish that will never approach.
   */
  progress?: number | null;
  error?: string | null;
  /** Whether the import can be committed — usually "a file has been read". */
  canImport: boolean;
  importLabel?: string;
  onImport: () => void;
  /**
   * True while the work the Import button started is running (writing the
   * project, sending the recording). The button spins and refuses a second
   * press, and the dialog cannot be dismissed meanwhile. Distinct from `busy`,
   * which also covers reading a file nobody pressed Import for.
   */
  importing?: boolean;
  onClose: () => void;
  size?: 'small' | 'medium' | 'large';
  /** Format-specific fields, shown under the chooser once there is something to show. */
  children?: ReactNode;
};

export function FileImportModal({
  open,
  title,
  description,
  accept,
  fileKind,
  fileName,
  onFile,
  onPickError,
  busy = false,
  busyLabel,
  progress = null,
  error,
  canImport,
  importLabel,
  onImport,
  importing = false,
  onClose,
  size = 'small',
  children,
}: FileImportModalProps) {
  const t = useT();
  const chooserId = useId();
  const chooser = useRef<FileChooserHandle>(null);
  const Chooser = fileChooser();
  // Resolved here, not as parameter defaults: a default is evaluated once at
  // module scope and would freeze the label in the language loaded first.
  const busyText = busyLabel ?? t('import.readingFile');
  const importText = importLabel ?? t('import.action');

  /*
    Opens the platform's chooser itself, the moment there is one to open.

    `useLayoutEffect`, not `useEffect`: React flushes layout effects
    synchronously within the same discrete event that changed `open` (the
    format being chosen), which is still inside the press's "user activation"
    window every browser requires before it will raise a file chooser from
    script. `useEffect`'s passive effects run after paint, outside that
    window, and the chooser silently would not open: the one failure mode
    that would be invisible in testing and obvious to every reader.
  */
  useLayoutEffect(() => {
    if (open) chooser.current?.open();
  }, [open]);

  /*
    Dismissing the chooser before anything was chosen closes the whole flow:
    there is nothing on screen yet for a reader to dismiss instead. Guarded
    on `fileName`: once a file exists, a *later* re-pick that gets cancelled
    must leave the dialog exactly as it was, not close what the reader is
    looking at.
  */
  const handleCancel = (): void => {
    if (!fileName) onClose();
  };

  const hasContent = busy || Boolean(fileName) || Boolean(error);
  const percent = progress === null ? 0 : Math.round(progress * 100);

  return (
    <>
      {/*
        Outside `FormModal`'s children on purpose: see the file comment.
        Present whenever `open` is true, whether or not the dialog itself
        has anything to show yet.
      */}
      {open && (
        <Chooser
          ref={chooser}
          id={chooserId}
          accept={accept}
          label={t('import.fileInput', { kind: fileKind })}
          disabled={busy}
          onFiles={files => {
            const file = files[0];
            if (file) onFile(file);
          }}
          onCancel={handleCancel}
          onError={pickError => {
            onPickError?.(pickError);
            // Nothing on screen to show it in: the flow ends, as a cancel's does.
            if (!hasContent) onClose();
          }}
        />
      )}

      <FormModal
        open={open && hasContent}
        title={title}
        onClose={onClose}
        size={size}
        // `actions`, not `onSave`: a Cancel belongs beside an import that creates
        // a project, and the shorthand renders one full-width button.
        actions={[
          { label: t('common.cancel'), onClick: onClose, disabled: importing },
          {
            label: importText,
            onClick: () => {
              if (!importing) onImport();
            },
            disabled: !canImport || busy,
            loading: importing,
            loadingLabel: t('common.importing'),
          },
        ]}
        saving={importing}
        // The top-bar × is named "Cancel" by default, which would collide with
        // the footer's Cancel and make both ambiguous.
        closeAriaLabel={t('common.closeDialog')}
      >
        {/* FormModal renders the title and names its own dialog, so neither is
            repeated here. */}
        <Box className='flex flex-col gap-4'>
          {description ? (
            typeof description === 'string' ? (
              <Text as='div' className='text-muted-foreground text-sm'>
                {description}
              </Text>
            ) : (
              <Box>{description}</Box>
            )
          ) : null}

          {/* The chooser, as the reader sees it: the chosen file's name, and
              a press picks another. */}
          <Button
            type='button'
            variant='outline'
            aria-label={t('import.chooseFile', { kind: fileKind })}
            disabled={busy}
            onClick={() => chooser.current?.open()}
            className='px-3 py-2 text-center'
          >
            {fileName ?? t('import.chooseFileEllipsis', { kind: fileKind })}
          </Button>

          {busy && (
            <Box className='flex flex-col gap-2'>
              <Box
                role='status'
                aria-live='polite'
                className='flex flex-row items-center gap-2'
              >
                {/* Decorative: the text beside it is the announcement. */}
                <Box as='span' aria-hidden>
                  <Spinner ariaLabel='Working' size='small' />
                </Box>
                <Text as='span' className='text-muted-foreground text-sm'>
                  {busyText}
                </Text>
                {progress !== null && (
                  <Text
                    as='span'
                    className='text-muted-foreground text-sm tabular-nums'
                  >
                    {`${percent}%`}
                  </Text>
                )}
              </Box>
              {progress !== null && (
                <Region
                  role='progressbar'
                  aria-label={busyText}
                  aria-valuenow={percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className='bg-border h-1 w-full overflow-hidden rounded-full'
                >
                  <Region
                    className={
                      IS_WEB
                        ? 'bg-primary h-full rounded-full transition-[width] duration-150'
                        : 'bg-primary h-full rounded-full'
                    }
                    style={{
                      width: `${Math.min(100, Math.max(0, progress * 100))}%`,
                    }}
                  />
                </Region>
              )}
            </Box>
          )}

          {error && (
            <Box
              role='alert'
              className='bg-destructive/10 rounded-md px-3 py-2'
            >
              <Text className='text-destructive text-sm'>{error}</Text>
            </Box>
          )}

          {children}
        </Box>
      </FormModal>
    </>
  );
}
