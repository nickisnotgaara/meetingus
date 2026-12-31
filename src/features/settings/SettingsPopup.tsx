import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useShortcuts } from '../../hooks/useShortcuts';
import { getModifierSymbol } from '../../utils/platformUtils';
import { useT } from '../../i18n';
import { Card, MeetingKbd, QuickSetting, Separator } from '@meetingus/ui';

const SettingsPopup = () => {
    const { shortcuts } = useShortcuts();
    const t = useT();
    const [isUndetectable, setIsUndetectable] = useState(false);
    const [useGroqFastText, setUseGroqFastText] = useState(() => {
        return localStorage.getItem('meetingus_groq_fast_text') === 'true';
    });
    const isFirstRender = React.useRef(true);

    const [fastResponseAvailable, setFastResponseAvailable] = useState(false);

    const loadCredentials = async () => {
        try {
            // @ts-ignore
            const creds = await window.electronAPI?.getStoredCredentials?.();
            const fast = await window.electronAPI?.getFastModel?.().catch(() => null);
            const codexCfg = await window.electronAPI?.getCodexCliConfig?.().catch(() => null);
            const codexSignedIn = codexCfg?.enabled
                ? !!(await window.electronAPI?.codexLoginStatus?.().catch(() => null))?.signedIn
                : false;
            const autoFastTier = !!(creds?.hasGroqKey || creds?.hasDeepseekKey || creds?.hasGeminiKey || creds?.hasOpenaiKey || creds?.hasClaudeKey);
            setFastResponseAvailable(!!(fast?.model || autoFastTier || creds?.hasMeetingusKey || codexSignedIn));
        } catch (e) {
            console.error("Failed to load settings:", e);
        }
    };

    useEffect(() => {
        loadCredentials();
        const handleFocus = () => loadCredentials();
        window.addEventListener('focus', handleFocus);
        // @ts-ignore
        const unsubscribeShown = window.electronAPI?.onSettingsWindowShown?.(() => {
            loadCredentials();
            try {
                window.electronAPI?.getUndetectable?.().then((state: boolean) => setIsUndetectable(state));
            } catch { /* non-fatal */ }
        });
        return () => {
            window.removeEventListener('focus', handleFocus);
            unsubscribeShown?.();
        };
    }, []);

    useEffect(() => {
        if (window.electronAPI?.getUndetectable) {
            window.electronAPI.getUndetectable().then((state: boolean) => {
                setIsUndetectable(state);
            });
        }
    }, []);

    useEffect(() => {
        if (window.electronAPI?.onUndetectableChanged) {
            const unsubscribe = window.electronAPI.onUndetectableChanged((newState: boolean) => {
                setIsUndetectable(newState);
                localStorage.setItem('meetingus_undetectable', String(newState));
            });
            return () => unsubscribe();
        }
    }, []);

    useEffect(() => {
        if (window.electronAPI?.onGroqFastTextChanged) {
            const unsubscribe = window.electronAPI.onGroqFastTextChanged((enabled: boolean) => {
                setUseGroqFastText(enabled);
                localStorage.setItem('meetingus_groq_fast_text', String(enabled));
            });
            return () => unsubscribe();
        }
    }, []);

    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;
            try {
                // @ts-ignore
                window.electronAPI?.setGroqFastTextMode(useGroqFastText);
            } catch (e) {
                console.error(e);
            }
            return;
        }
        localStorage.setItem('meetingus_groq_fast_text', String(useGroqFastText));
        try {
            // @ts-ignore - electronAPI not typed in this file yet
            window.electronAPI?.setGroqFastTextMode(useGroqFastText);
        } catch (e) {
            console.error(e);
        }
    }, [useGroqFastText]);

    const [showTranscript, setShowTranscript] = useState(() => {
        const stored = localStorage.getItem('meetingus_interviewer_transcript');
        return stored !== 'false';
    });

    useEffect(() => {
        const handleStorage = () => {
            const stored = localStorage.getItem('meetingus_interviewer_transcript');
            setShowTranscript(stored !== 'false');
        };
        window.addEventListener('storage', handleStorage);
        return () => window.removeEventListener('storage', handleStorage);
    }, []);

    const contentRef = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const panel = contentRef.current;
        if (!panel) return;
        const report = () => {
            const style = getComputedStyle(panel);
            try {
                window.electronAPI?.updateContentDimensions?.({
                    width: Math.ceil(parseFloat(style.width)),
                    height: Math.ceil(parseFloat(style.height)),
                })?.catch?.(() => {});
            } catch (e) {
                console.warn("Failed to update dimensions", e);
            }
        };
        report();
        const observer = new ResizeObserver(report);
        observer.observe(panel);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        // @ts-ignore
        const unsubscribe = window.electronAPI?.onSettingsWindowShown?.(() => {
            const panel = contentRef.current;
            if (!panel || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            panel.animate(
                [
                    { opacity: 0, transform: 'translateY(-4px)' },
                    { opacity: 1, transform: 'none' },
                ],
                { duration: 140, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
            );
        });
        return () => unsubscribe?.();
    }, []);

    const renderToggleRow = (row: {
        key: string;
        label: string;
        checked: boolean;
        onChange: (checked: boolean) => void;
        disabled?: boolean;
    }) => (
        <QuickSetting
            key={row.key}
            checked={row.checked}
            disabled={row.disabled}
            label={row.label}
            onChange={row.onChange}
        />
    );

    const renderShortcutRow = (row: { key: string; label: string; keys: string[] }) => (
        <div key={row.key} className="meetingus-shortcut-row">
            <span className="meetingus-shortcut-label">{row.label}</span>
            <span className="meetingus-shortcut-keys">
                {row.keys.map((key, index) => (
                    <MeetingKbd key={index}>{key}</MeetingKbd>
                ))}
            </span>
        </div>
    );

    return (
        <div className="meetingus-quick-host">
            <Card ref={contentRef} className="meetingus-quick-panel">
                <div className="meetingus-quick-section">
                    {renderToggleRow({
                        key: 'undetectable',
                        label: isUndetectable ? t('Undetectable') : t('Detectable'),
                        checked: isUndetectable,
                        onChange: (newState) => {
                            setIsUndetectable(newState);
                            localStorage.setItem('meetingus_undetectable', String(newState));
                            window.electronAPI?.setUndetectable(newState);
                        },
                    })}
                    {renderToggleRow({
                        key: 'fast-response',
                        label: t('Fast Response'),
                        checked: useGroqFastText,
                        disabled: !fastResponseAvailable,
                        onChange: setUseGroqFastText,
                    })}
                    {renderToggleRow({
                        key: 'transcript',
                        label: t('Transcript'),
                        checked: showTranscript,
                        onChange: (newState) => {
                            setShowTranscript(newState);
                            localStorage.setItem('meetingus_interviewer_transcript', String(newState));
                            window.dispatchEvent(new Event('storage'));
                        },
                    })}
                </div>
                <Separator className="meetingus-quick-divider" />
                <div className="meetingus-quick-section">
                    <p className="meetingus-quick-heading">{t('Shortcuts')}</p>
                    {renderShortcutRow({
                        key: 'show-hide',
                        label: t('Show/Hide'),
                        keys: shortcuts.toggleVisibility || [getModifierSymbol('cmd'), getModifierSymbol('shift'), '9'],
                    })}
                    {renderShortcutRow({
                        key: 'screenshot',
                        label: t('Screenshot'),
                        keys: shortcuts.takeScreenshot || [getModifierSymbol('cmd'), 'H'],
                    })}
                </div>
            </Card>
        </div>
    );
};

export default SettingsPopup;
