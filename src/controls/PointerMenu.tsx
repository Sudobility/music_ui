/**
 * A list of actions opened on the thing they act on.
 *
 * Where it opens is the platform's: on the web a menu positioned at the
 * pointer, kept inside the window, that takes focus and closes on Escape and
 * on a press elsewhere (the contract's `ActionMenu` with a point `anchor`).
 * The page under it stays live (`passThrough`): a click elsewhere closes the
 * menu and still lands on what was clicked, and a right click elsewhere
 * closes it and opens the menu of what was right-clicked, at the new point.
 * On React Native it is a sheet (the contract's `FormModal`), because a popover
 * anchored to a finger is under the finger and hides the thing it is about.
 *
 * What it lists (entries, their order, which are live, the subject) is the
 * caller's, already in words.
 */
import {
  ActionMenu,
  Box,
  Button,
  FormModal,
  Text,
} from '@sudobility/ui/components';
import { useT } from '../host';
import { IS_WEB } from './bar';

/**
 * The web menu's look, on the contract's panel: a context menu's width. Its
 * rows are a pointer's (`density='compact'`), and it draws no heading: the
 * `title` is the menu's accessible name (`aria-label`), and what it is about
 * is the subject line.
 */
const WEB_MENU = 'w-52 rounded-md py-1';

export interface PointerMenuEntry {
  key: string;
  label: string;
  /** Offered but unavailable: shown rather than hidden, so the list keeps its shape. */
  disabled?: boolean;
}

export interface PointerMenuProps {
  open: boolean;
  /** Web: viewport coordinates of the press that opened it. */
  x?: number;
  y?: number;
  /** The menu's accessible name; the sheet's title. */
  title: string;
  /** What the entries act on, said before the verbs. */
  subject?: string | null;
  entries: readonly PointerMenuEntry[];
  /** A closing line under the entries. */
  hint?: string;
  /** An entry was chosen. Closing is the caller's (`onClose`). */
  onChoose: (key: string) => void;
  /** Dismissed without choosing: Escape, a press elsewhere, the sheet's ×. */
  onClose: () => void;
}

export function PointerMenu({
  open,
  x,
  y,
  title,
  subject,
  entries,
  hint,
  onChoose,
  onClose,
}: PointerMenuProps) {
  const t = useT();
  if (IS_WEB) {
    return (
      <ActionMenu
        open={open}
        anchor={{ x: x ?? 0, y: y ?? 0 }}
        aria-label={title}
        density='compact'
        passThrough
        {...(subject === null || subject === undefined ? {} : { subject })}
        items={entries.map(entry => ({
          label: entry.label,
          disabled: entry.disabled === true,
          onClick: () => onChoose(entry.key),
        }))}
        {...(hint ? { hint } : {})}
        /*
          The contract's menu reports a choice as a close (`'select'`) and
          then runs the entry. Here closing after a choice is the caller's,
          as it is for the sheet, so only a dismissal is passed on.
        */
        onClose={reason => {
          if (reason !== 'select') onClose();
        }}
        className={WEB_MENU}
      />
    );
  }
  return (
    <FormModal
      open={open}
      title={title}
      onClose={onClose}
      /*
        No bottom bar: every row acts, so a Save would be a second way to do
        what tapping already did, and a Cancel would duplicate the × the shell
        carries.
      */
      actions={[]}
      closeAriaLabel={t('common.closeDialog')}
    >
      <Box className='flex flex-col gap-2 p-1'>
        {subject === null || subject === undefined ? null : (
          <Text className='text-muted-foreground text-sm font-medium'>
            {subject}
          </Text>
        )}
        {entries.map(entry => (
          <Button
            key={entry.key}
            variant='secondary'
            disabled={entry.disabled === true}
            onClick={() => onChoose(entry.key)}
            aria-label={entry.label}
          >
            {entry.label}
          </Button>
        ))}
        {hint ? (
          <Text className='text-muted-foreground text-sm'>{hint}</Text>
        ) : null}
      </Box>
    </FormModal>
  );
}
