/**
 * The drop-down menus of the editor's bars: the app bar's export, snapshot,
 * theme and settings menus, and the status bar's issues panel.
 *
 * One scope per layout (`BarMenuScope`) holds which menu is open, so opening
 * one closes the other, and closes it on a press anywhere else. The scope is
 * a container that sees every click inside the layout (dialogs included: a
 * portal's events bubble through the React tree); a menu marks the clicks
 * that land inside itself, which reach the scope after it. The press that
 * closes a menu still lands on what was pressed, as it always did.
 *
 * It used to be one `pointerdown` listener on `document` per menu, with a ref
 * to the menu's element. The contract's containers take no ref, and a press
 * handled as a click closes the menu on release rather than on contact, which
 * is the one difference.
 */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Box, Pressable, Text, cn } from '@sudobility/ui/components';

type MenuScope = {
  open: string | null;
  setOpen: (name: string | null) => void;
  /** Says the click being handled landed inside a menu or its trigger. */
  markInside: () => void;
};

const MenuScopeContext = createContext<MenuScope | null>(null);

export type BarMenuScopeProps = {
  /** The container's element and classes: the layout's root. */
  as?: 'div' | 'header';
  className?: string;
  children: ReactNode;
};

/**
 * The container the menus close against. Everything a press outside a menu
 * can land on is inside it.
 */
export function BarMenuScope({ as, className, children }: BarMenuScopeProps) {
  const [open, setOpen] = useState<string | null>(null);
  const inside = useRef(false);
  const markInside = useCallback(() => {
    inside.current = true;
  }, []);
  const scope = useMemo(
    () => ({ open, setOpen, markInside }),
    [open, markInside]
  );
  return (
    <MenuScopeContext.Provider value={scope}>
      <Box
        {...(as ? { as } : {})}
        {...(className ? { className } : {})}
        onClick={() => {
          // A menu's own clicks arrive here after it marked them.
          if (!inside.current) setOpen(null);
          inside.current = false;
        }}
      >
        {children}
      </Box>
    </MenuScopeContext.Provider>
  );
}

export type BarMenuState = {
  open: boolean;
  setOpen: (open: boolean) => void;
  toggle: () => void;
  /** For the menu's wrapper: marks its clicks as inside. */
  markInside: () => void;
};

/**
 * One menu's state, by name. Outside a `BarMenuScope` it is plain local
 * state: the menu opens and closes from its trigger and its items only.
 */
export function useBarMenu(name: string): BarMenuState {
  const scope = useContext(MenuScopeContext);
  const [local, setLocal] = useState(false);
  const open = scope ? scope.open === name : local;
  const setScoped = scope?.setOpen;
  const setOpen = useCallback(
    (next: boolean) => {
      if (setScoped) setScoped(next ? name : null);
      else setLocal(next);
    },
    [setScoped, name]
  );
  const toggle = useCallback(() => setOpen(!open), [setOpen, open]);
  const markScoped = scope?.markInside;
  const markInside = useCallback(() => markScoped?.(), [markScoped]);
  return { open, setOpen, toggle, markInside };
}

/**
 * The wrapper a trigger and its menu share: what the menu is positioned
 * against, and what counts as inside it.
 */
export function BarMenuAnchor({
  menu,
  children,
}: {
  menu: BarMenuState;
  children: ReactNode;
}) {
  return (
    <Box className='relative' onClick={menu.markInside}>
      {children}
    </Box>
  );
}

/** The panel's skin, wherever it is anchored. */
const PANEL_CLASS = 'bg-card border border-border rounded-md shadow-lg';

/** Dropped beneath the trigger, from its left or its right edge. */
const MENU_LEFT_CLASS = cn(
  PANEL_CLASS,
  'absolute left-0 top-full z-10 mt-1 min-w-[160px] py-1 text-left'
);
const MENU_RIGHT_CLASS = cn(
  PANEL_CLASS,
  'absolute right-0 top-full z-10 mt-1 min-w-[160px] py-1 text-left'
);

/** A `menu` dropped beneath its trigger. Rendered only while open. */
export function BarMenu({
  align,
  children,
}: {
  align: 'left' | 'right';
  children: ReactNode;
}) {
  return (
    <Box
      role='menu'
      className={align === 'left' ? MENU_LEFT_CLASS : MENU_RIGHT_CLASS}
    >
      {children}
    </Box>
  );
}

/** A panel raised above its trigger, from its right edge (the status bar's). */
export const BAR_PANEL_UP_CLASS = cn(
  PANEL_CLASS,
  'absolute bottom-full right-0 z-10 mb-1 max-h-[320px] min-w-[280px] overflow-auto p-1'
);

/**
 * A menu row: a ghost button the menu's width, at the touch-target height
 * the library's buttons have.
 */
const ITEM_CLASS =
  'flex min-h-[44px] w-full flex-row items-center justify-start whitespace-nowrap rounded-none px-3 py-1.5 text-left text-foreground transition-colors duration-200 hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50';
const ITEM_SELECTED_CLASS = cn(ITEM_CLASS, 'bg-accent text-accent-foreground');

export type BarMenuItemProps = {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  /** The entry that is in effect (the theme in use). */
  selected?: boolean;
};

export function BarMenuItem({
  label,
  onClick,
  disabled = false,
  selected = false,
}: BarMenuItemProps) {
  return (
    <Pressable
      role='menuitem'
      onClick={onClick}
      disabled={disabled}
      className={selected ? ITEM_SELECTED_CLASS : ITEM_CLASS}
    >
      <Text as='span' className='text-sm font-medium text-inherit'>
        {label}
      </Text>
    </Pressable>
  );
}

/** A menu entry as data: what a host hands a bar for one of its menus. */
export type BarMenuEntry = BarMenuItemProps & { key: string };
