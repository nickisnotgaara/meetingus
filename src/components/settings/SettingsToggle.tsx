import React from 'react';
import { MeetingSwitch } from '@meetingus/ui';

export interface SettingsToggleProps {
    checked: boolean;
    onChange: () => void;
    /** Required: these switches have no visible text of their own. */
    label: string;
    title?: string;
    disabled?: boolean;
    /** Kept for callers; presentation is owned by the Meetingus switch. */
    className?: string;
}

export const SettingsToggle: React.FC<SettingsToggleProps> = ({
    checked,
    onChange,
    label,
    title,
    disabled = false,
}) => (
    <MeetingSwitch
        checked={checked}
        onChange={() => onChange()}
        label={label}
        title={title}
        disabled={disabled}
    />
);
