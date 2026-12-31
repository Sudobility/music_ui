/**
 * A segmented tab strip over scrolling panels: one of N sections at the top
 * of a panel, the chosen section's content below it.
 *
 * The strip is the contract's `SegmentedControl` on both platforms (a
 * `tablist` of `tab`s on the web; a real `UISegmentedControl` on iOS, a drawn
 * strip on macOS, a tab row elsewhere). Under it the web keeps `Tabs` /
 * `TabsContent`, which give each panel its `tabpanel` role, and lets the
 * panel scroll with its container; React Native scrolls the panel itself.
 */
import type { ReactElement, ReactNode } from 'react';
import {
  Box,
  ScrollArea,
  SegmentedControl,
  Tabs,
  TabsContent,
} from '@sudobility/ui/components';
import { IS_WEB } from './bar';

export interface TabPanelOption<Value extends string = string> {
  value: Value;
  label: string;
}

export interface TabPanelsProps<Value extends string = string> {
  /** The accessible name of the strip: what these sections belong to. */
  label: string;
  options: readonly TabPanelOption<Value>[];
  value: Value;
  onChange: (value: Value) => void;
  /** Names the strip for a test. */
  testID?: string;
  /** The content of one section. Only the chosen section is mounted. */
  renderPanel: (value: Value) => ReactNode;
}

export function TabPanels<Value extends string = string>({
  label,
  options,
  value,
  onChange,
  testID,
  renderPanel,
}: TabPanelsProps<Value>): ReactElement {
  const strip = (
    <SegmentedControl
      label={label}
      options={options.map(option => ({
        value: option.value,
        label: option.label,
      }))}
      value={value}
      onChange={next => onChange(next as Value)}
      {...(testID ? { testID } : {})}
      // The inspector's tight four-tab tuning.
      triggerClassName='px-2'
    />
  );
  if (!IS_WEB) {
    return (
      <>
        {strip}
        <ScrollArea className='flex-1'>
          <Box className='flex flex-col gap-3 p-3'>
            {renderPanel(value) ?? null}
          </Box>
        </ScrollArea>
      </>
    );
  }
  return (
    <Tabs value={value} onValueChange={next => onChange(next as Value)}>
      {strip}
      {options.map(option => (
        <TabsContent key={option.value} value={option.value}>
          {option.value === value ? (renderPanel(option.value) ?? null) : null}
        </TabsContent>
      ))}
    </Tabs>
  );
}
