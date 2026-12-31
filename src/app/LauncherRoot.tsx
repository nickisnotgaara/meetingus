import { useCallback, useEffect, useRef, useState } from 'react';
import { MeetingButton } from '@meetingus/ui';
import Launcher, { type LauncherRequest } from '../features/launcher/Launcher';
import SettingsOverlay from '../features/settings/SettingsOverlay';
import { ErrorBoundary } from './ErrorBoundary';
import OverlayBanner from '../components/ui/OverlayBanner';
import { useT } from '../i18n';
import { useDiagramRenderHost } from '../lib/diagram/diagramRuntime';
import { savedMeetingAudio } from '../lib/startMeetingRequest';
import { isMac } from '../utils/platformUtils';

export default function LauncherRoot() {
    const t = useT();
    const [request, setRequest] = useState<LauncherRequest | null>(null);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [settingsTab, setSettingsTab] = useState({ tab: 'general', sequence: 0 });
    const [startFailure, setStartFailure] = useState<'microphone' | 'other' | null>(null);
    const starting = useRef(false);

    useDiagramRenderHost();

    const openSettings = useCallback((tab = 'general') => {
        setSettingsTab((previous) => ({ tab, sequence: previous.sequence + 1 }));
        setSettingsOpen(true);
    }, []);

    useEffect(() => {
        const api = window.electronAPI;
        const reveal = window.requestAnimationFrame(() => api?.notifyLauncherRevealComplete?.());
        const offSettings = api?.onOpenSettingsTab?.(openSettings);
        const offMeeting = api?.onLauncherOpenMeeting?.((id) => {
            if (!id) return;
            setSettingsOpen(false);
            setRequest((previous) => ({ kind: 'meeting', id, seq: (previous?.seq ?? 0) + 1 }));
        });
        return () => {
            window.cancelAnimationFrame(reveal);
            offSettings?.();
            offMeeting?.();
        };
    }, [openSettings]);

    async function startMeeting() {
        if (starting.current) return;
        starting.current = true;
        setStartFailure(null);

        try {
            const api = window.electronAPI;
            const audio = savedMeetingAudio();
            const retention = await api.getMeetingRetention?.().catch(() => 'forever');
            const result = await api.startMeeting({ audio, doNotPersist: retention === 'never' });
            if (!result.success) {
                setStartFailure(result.code === 'mic-permission-denied' ? 'microphone' : 'other');
            }
        } catch (error) {
            const isMicError = typeof error === 'object' && error !== null
                && 'code' in error && error.code === 'mic-permission-denied';
            setStartFailure(isMicError ? 'microphone' : 'other');
        } finally {
            starting.current = false;
        }
    }

    return (
        <ErrorBoundary context="Launcher">
            <div className="relative h-full min-h-0 w-full bg-transparent">
                {!isMac && (
                    <div data-opacity-preview-surface="" aria-hidden="true"
                        className="pointer-events-none absolute inset-0 -z-10 bg-black" />
                )}
                <div id="launcher-container" className="relative h-full w-full">
                    <Launcher request={request} onStartMeeting={startMeeting} onOpenSettings={openSettings} />
                </div>
                <SettingsOverlay
                    isOpen={settingsOpen}
                    onClose={() => setSettingsOpen(false)}
                    initialTab={settingsTab.tab}
                    initialTabSeq={settingsTab.sequence}
                />
                {startFailure && (
                    <OverlayBanner
                        className="absolute inset-x-4 bottom-4 z-[250]"
                        tone="error"
                        message={startFailure === 'microphone'
                            ? t('Meetingus needs microphone access to record.')
                            : t('Could not start the meeting. Try again.')}
                        actions={startFailure === 'microphone' && (
                            <MeetingButton variant="secondary" onPress={() => { void window.electronAPI.openMicSettings(); }}>
                                {t('Open microphone settings')}
                            </MeetingButton>
                        )}
                        onDismiss={() => setStartFailure(null)}
                        dismissLabel={t('Dismiss')}
                    />
                )}
            </div>
        </ErrorBoundary>
    );
}
