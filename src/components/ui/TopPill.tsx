import { ChevronDown, ChevronUp, PanelTop, Square } from 'lucide-react';
import { ButtonGroup, MeetingButton } from '@meetingus/ui';
import { useT } from '../../i18n';

interface TopPillProps {
    expanded: boolean;
    onToggle: () => void;
    onQuit: () => void;
    appearance?: unknown;
    onLogoClick?: () => void;
    interfaceTheme?: string;
    stopLockSeconds?: number;
    stopLockLabel?: string;
}

function StopFace({ seconds }: { seconds: number }) {
    return seconds > 0
        ? <span className="guide-stop-count text-[11px] font-semibold tabular-nums leading-none">{seconds}</span>
        : <Square size={12} fill="currentColor" aria-hidden="true" />;
}

export default function TopPill({
    expanded,
    onToggle,
    onQuit,
    onLogoClick,
    stopLockSeconds = 0,
    stopLockLabel,
}: TopPillProps) {
    const locked = stopLockSeconds > 0;
    const t = useT();
    return (
        <ButtonGroup className="meetingus-top-pill" size="sm" aria-label={t('Meeting')}>
            <MeetingButton
                variant="icon"
                size="sm"
                ariaLabel={t('Open launcher')}
                onPress={() => onLogoClick?.()}
            >
                <PanelTop size={14} aria-hidden="true" />
            </MeetingButton>
            <MeetingButton variant="ghost" size="sm" onPress={onToggle}>
                {expanded ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
                <span>{t(expanded ? 'Hide' : 'Show')}</span>
            </MeetingButton>
            <MeetingButton
                variant="icon"
                size="sm"
                className="meetingus-top-pill-stop"
                ariaLabel={locked ? stopLockLabel : t('Stop')}
                dataGuide="overlay-stop"
                isDisabled={locked}
                onPress={onQuit}
            >
                <StopFace seconds={stopLockSeconds} />
            </MeetingButton>
        </ButtonGroup>
    );
}
