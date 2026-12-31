/**
 * The least a touch control may measure, in points: 44 on iOS and macOS (and
 * for a pointer), 48dp on Android. The figure of `@sudobility/components-rn`,
 * which the contract does not export.
 */
import { UI_PLATFORM } from '@sudobility/ui';

export const MIN_TOUCH_TARGET = UI_PLATFORM === 'android' ? 48 : 44;
