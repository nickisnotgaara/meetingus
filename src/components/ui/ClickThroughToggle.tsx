import React from 'react';
import { MousePointer2 } from 'lucide-react';
import { MeetingButton } from '@meetingus/ui';

export interface ClickThroughToggleProps {
  on: boolean;
  onToggle: () => void;
  /** Display keys of the exit shortcut, e.g. ['Ctrl', 'Shift', 'B']. */
  keys: string[];
  /** The words after the keys, e.g. t('to exit'). */
  exitLabel: string;
  ariaLabel: string;
  /** Kept for callers; the utility button no longer expands. */
  settleMs?: number;
}

export const CLICK_THROUGH_PILL_CHROME_PX = 38;

const ClickThroughToggle: React.FC<ClickThroughToggleProps> = ({
  on,
  onToggle,
  keys,
  exitLabel,
  ariaLabel,
}) => (
  <MeetingButton
    variant="ghost"
    size="sm"
    isIconOnly
    onPress={onToggle}
    aria-pressed={on}
    aria-label={ariaLabel}
    title={keys.length ? `${ariaLabel} (${keys.join(' + ')} ${exitLabel})` : ariaLabel}
    className="meetingus-overlay-utility"
  >
    <MousePointer2 size={14} aria-hidden="true" />
  </MeetingButton>
);

export default ClickThroughToggle;
