/**
 * The style menu and the instrument menu, as `Select` children, for a form
 * that composes its own `Select` (New Project's fields).
 *
 * The lists are the shared ones (`useStyleOptions`, `useInstrumentOptions`
 * of `./options`), which the library's other forms hand to `OptionSelect`:
 * grouped under headings on the web (styles under their families;
 * instruments as voices first, kits next, then the GM families), flat on
 * React Native, whose select draws no headings, with the family in each
 * label instead. A heading is a heading only; the value chosen is one entry.
 */
import {
  SelectGroup,
  SelectItem,
  SelectLabel,
} from '@sudobility/ui/components';
import { useInstrumentOptions, useStyleOptions } from './options';
import type { OptionEntry } from './options';

function OptionSelectItems({ entries }: { entries: readonly OptionEntry[] }) {
  return (
    <>
      {entries.map(entry =>
        'options' in entry ? (
          <SelectGroup key={entry.key ?? entry.label}>
            <SelectLabel>{entry.label}</SelectLabel>
            {entry.options.map(option => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectGroup>
        ) : (
          <SelectItem key={entry.value} value={entry.value}>
            {entry.label}
          </SelectItem>
        )
      )}
    </>
  );
}

/** "No style", then each family heading with its styles. */
export function StyleSelectItems() {
  return <OptionSelectItems entries={useStyleOptions()} />;
}

/** Every instrument a part can be written for. */
export function InstrumentSelectItems() {
  return <OptionSelectItems entries={useInstrumentOptions()} />;
}
