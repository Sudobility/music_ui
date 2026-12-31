/**
 * The controls every area is built from (`src/controls`: `ToolButton`,
 * `MenuSelect`, `PendingButton`, `Region`; `src/icons/Glyph`), as the web
 * renders them. Their React Native rendering is tested in `music_app_rn`
 * (jest), since this runner is vitest + jsdom.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { act, renderHook } from '@testing-library/react';
import { NOTATION_ICONS, NOTATION_ICON_VIEWBOX } from '@sudobility/music_types';
import {
  ControlsSheet,
  IconButton,
  InstrumentIcon,
  NotationIcon,
  OverflowMenu,
  PendingButton,
  Region,
  ToneIcon,
  ToolbarSelect,
  useContainerSize,
} from '../src';
import { Glyph } from '../src/icons/Glyph';
import { InkSpinner } from '../src/controls/InkSpinner';
import { useInk } from '../src/theme/ink';
import { KEY_TEXTS, renderWithHost } from './render';

describe('IconButton (web)', () => {
  it('is a named button that runs its action', () => {
    const onClick = vi.fn();
    renderWithHost(
      <IconButton label='Copy' onClick={onClick}>
        <NotationIcon name='SharpIcon' />
      </IconButton>
    );
    const button = screen.getByRole('button', { name: 'Copy' });
    expect(button).not.toHaveAttribute('aria-pressed');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('reports a toggle as aria-pressed and hands the glyph no ink of its own', () => {
    const tones: unknown[] = [];
    renderWithHost(
      <IconButton label='Loop' pressed onClick={() => undefined}>
        {tone => {
          tones.push(tone);
          return <NotationIcon name='MetronomeIcon' />;
        }}
      </IconButton>
    );
    expect(screen.getByRole('button', { name: 'Loop' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    // The web glyph inherits the pressed button's inverse ink.
    expect(tones).toEqual([undefined]);
  });

  it('refuses a press and shows a spinner while loading', () => {
    const onClick = vi.fn();
    renderWithHost(
      <IconButton label='Save' loading onClick={onClick}>
        <NotationIcon name='SharpIcon' />
      </IconButton>
    );
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByTestId('button-spinner')).toBeInTheDocument();
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('spins in the glyph`s ink, in light and dark alike', () => {
    renderWithHost(<InkSpinner color='#123456' />);
    const spinner = screen.getByTestId('button-spinner');
    // The ring is `currentColor`; no theme states a ring of its own.
    expect(spinner).toHaveClass('border-current', 'border-t-transparent');
    expect(spinner.className).not.toContain('dark:');
    expect(spinner).toHaveAttribute('aria-hidden', 'true');
  });

  it('is disabled when asked', () => {
    renderWithHost(
      <IconButton label='Undo' disabled onClick={() => undefined}>
        <NotationIcon name='SharpIcon' />
      </IconButton>
    );
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
  });
});

describe('ToolbarSelect (web)', () => {
  it('names its trigger and disables it', () => {
    renderWithHost(
      <ToolbarSelect
        label='Speed'
        value='1'
        disabled
        onChange={() => undefined}
        options={[
          { value: '0.5', label: '0.5x' },
          { value: '1', label: '1x' },
        ]}
      />
    );
    const trigger = screen.getByRole('combobox', { name: 'Speed' });
    expect(trigger).toBeDisabled();
    expect(trigger).toHaveTextContent('1x');
  });
});

describe('PendingButton (web)', () => {
  it('shows its children and takes a press when idle', () => {
    const onClick = vi.fn();
    renderWithHost(<PendingButton onClick={onClick}>Save</PendingButton>);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('says it is waiting and refuses a second press while pending', () => {
    const onClick = vi.fn();
    renderWithHost(
      <PendingButton pending pendingLabel='Saving…' onClick={onClick}>
        Save
      </PendingButton>
    );
    const button = screen.getByRole('button', { name: 'Saving…' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByTestId('button-spinner')).toBeInTheDocument();
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('Region (web)', () => {
  it('carries a role, a name, a test id and numeric layout', () => {
    renderWithHost(
      <Region
        role='toolbar'
        aria-label='Transport'
        testID='bar'
        style={{ minWidth: 44 }}
      >
        <Region aria-hidden />
      </Region>
    );
    const bar = screen.getByRole('toolbar', { name: 'Transport' });
    expect(bar).toHaveAttribute('data-testid', 'bar');
    expect(bar).toHaveStyle({ minWidth: '44px' });
    expect(bar.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('reports its size once laid out', () => {
    const onSize = vi.fn();
    renderWithHost(<Region onSize={onSize} />);
    expect(onSize).toHaveBeenCalledWith({ width: 0, height: 0 });
  });
});

describe('useContainerSize', () => {
  it('is unmeasured until a size arrives, and keeps identity for the same size', () => {
    const { result } = renderHook(() => useContainerSize());
    expect(result.current.measured).toBe(false);
    act(() => result.current.onSize({ width: 320, height: 48 }));
    expect(result.current.measured).toBe(true);
    const first = result.current.size;
    act(() => result.current.onSize({ width: 320, height: 48 }));
    expect(result.current.size).toBe(first);
  });
});

describe('Glyph (web)', () => {
  it('draws currentColor at the stated size, hidden from assistive technology', () => {
    const { container } = renderWithHost(
      <Glyph
        shapes={NOTATION_ICONS.SharpIcon}
        viewBox={NOTATION_ICON_VIEWBOX}
        size={24}
        tone='muted'
      />
    );
    const svg = container.querySelector('svg')!;
    expect(svg).toHaveAttribute('viewBox', '0 0 24 24');
    expect(svg).toHaveAttribute('fill', 'currentColor');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('width', '24');
    expect(svg).toHaveAttribute('height', '24');
    expect(svg).toHaveClass('text-muted-foreground');
    expect(svg.children.length).toBe(NOTATION_ICONS.SharpIcon.length);
  });

  it('inherits its ink when no tone is named (a pressed toggle inverts it)', () => {
    const { container } = renderWithHost(<NotationIcon name='SharpIcon' />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('class')).not.toMatch(/text-/);
    expect(svg).toHaveAttribute('width', '18');
    expect(svg).toHaveAttribute('height', '18');
  });

  it('draws an instrument as strokes with no fill', () => {
    const { container } = renderWithHost(
      <InstrumentIcon track={{ clef: 'treble', midiProgram: 0 }} />
    );
    const svg = container.querySelector('svg')!;
    expect(svg).toHaveAttribute('fill', 'none');
    expect(svg).toHaveAttribute('stroke', 'currentColor');
    expect(svg).toHaveAttribute('width', '16');
    expect(svg).toHaveAttribute('height', '16');
  });

  it("has no ink value on the web: the colour is the element's own", () => {
    const { result } = renderHook(() => useInk());
    expect(result.current.foreground).toBe('currentColor');
  });
});

describe('ToneIcon', () => {
  it('draws the host icon for a name, sized and inked by class', () => {
    const Play = ({ className }: { className?: string }) => (
      <i data-testid='play' className={className} />
    );
    renderWithHost(<ToneIcon name='play' size={20} tone='primary' />, {
      icons: { play: Play },
    });
    const icon = screen.getByTestId('play');
    expect(icon).toHaveClass('size-5', 'text-primary', 'shrink-0');
  });
});

describe('OverflowMenu and ControlsSheet', () => {
  it('draws nothing with no actions', () => {
    const { container } = renderWithHost(<OverflowMenu actions={[]} />, {
      texts: KEY_TEXTS,
    });
    expect(container).toBeEmptyDOMElement();
  });

  it('opens a sheet of actions and runs the one pressed', () => {
    const onClick = vi.fn();
    renderWithHost(
      <OverflowMenu
        actions={[
          { key: 'a', label: 'Export', onClick },
          {
            key: 'b',
            label: 'Print',
            onClick: () => undefined,
            disabled: true,
          },
        ]}
      />,
      { texts: KEY_TEXTS }
    );
    fireEvent.click(screen.getByRole('button', { name: 'editor.moreActions' }));
    expect(screen.getByRole('button', { name: 'Print' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('lays out each control beside its label', () => {
    renderWithHost(
      <ControlsSheet
        open
        title='More'
        onClose={() => undefined}
        rows={[{ key: 'loop', label: 'Loop', control: <i data-testid='c' /> }]}
      />,
      { texts: KEY_TEXTS }
    );
    expect(screen.getByText('Loop')).toBeInTheDocument();
    expect(screen.getByTestId('c')).toBeInTheDocument();
  });
});
