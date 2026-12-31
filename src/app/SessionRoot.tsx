import { useEffect, useState } from 'react';
import { ErrorBoundary } from './ErrorBoundary';
import MeetingusInterface from '../features/meeting/MeetingusInterface';
import { useDiagramRenderHost } from '../lib/diagram/diagramRuntime';
import { clampOverlayOpacity, getDefaultOverlayOpacity, OVERLAY_OPACITY_DEFAULT } from '../lib/overlayAppearance';

const opacityKey = 'meetingus_overlay_opacity';

export default function SessionRoot() {
    const [opacity, setOpacity] = useState(() => {
        const stored = Number.parseFloat(localStorage.getItem(opacityKey) ?? '');
        return Number.isFinite(stored) && stored !== OVERLAY_OPACITY_DEFAULT
            ? clampOverlayOpacity(stored)
            : getDefaultOverlayOpacity();
    });
    useDiagramRenderHost();

    useEffect(() => {
        const api = window.electronAPI;
        const offOpacity = api?.onOverlayOpacityChanged?.(setOpacity);
        const offTheme = api?.onThemeChanged?.(() => {
            if (!localStorage.getItem(opacityKey)) setOpacity(getDefaultOverlayOpacity());
        });
        return () => {
            offOpacity?.();
            offTheme?.();
        };
    }, []);

    return (
        <ErrorBoundary context="Overlay">
            <div className="relative h-full w-full overflow-hidden bg-transparent">
                <MeetingusInterface overlayOpacity={opacity} interfaceTheme="meetingus" />
            </div>
        </ErrorBoundary>
    );
}
