import React, { useState, useEffect, useRef, useLayoutEffect, useCallback } from 'react';
import { LANG_NATIVE_NAMES, useLanguage } from '../../i18n';



import { Mic, Speaker, Monitor, Keyboard, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Camera, RotateCcw, Eye, MessageSquare, Crop, Power, Palette, Ghost, Sun, Moon, RefreshCw, Globe, Sparkles, Zap, PointerOff, AlertCircle, Languages, Volume2, CornerDownRight, AppWindow, FlaskConical } from 'lucide-react';


import { analytics } from '../../lib/analytics/analytics.service';

import { ErrorBoundary } from '../../app/ErrorBoundary';












import { useShortcuts } from '../../hooks/useShortcuts';
import { isLinux, isWindows } from '../../utils/platformUtils';
import { SettingsToggle } from '../../components/settings/SettingsToggle';
import { useResolvedTheme } from '../../hooks/useResolvedTheme';
import { clampOverlayOpacity, OVERLAY_OPACITY_DEFAULT, getDefaultOverlayOpacity } from '../../lib/overlayAppearance';
import { getMeetingInterfaceTheme, type MeetingInterfaceTheme } from '../../lib/meetingInterfaceTheme';


import { KeyRecorder } from '../../components/ui/KeyRecorder';
import { useConfirmDialog } from '../../components/ui/ConfirmDialog';



import { Presence, SettingsMotionReady } from '../../components/settings/SettingsRow';
import { AIProvidersSettings } from '../../components/settings/AIProvidersSettings';


import { Card, MeetingButton, MeetingSelect, Modal, Tabs } from '@meetingus/ui';



import { isPlansTab, plansViewTransition } from '../../lib/funnel/plansViewed.mjs';
import { plansVisit } from '../../lib/funnel/plansVisit.mjs';

// Shared with the main process so the picker cannot offer a model the ipc
// validator rejects. Pure data module — no node/electron imports.







// ---------------------------------------------------------------------------
// StarRating — renders filled/empty stars for culture ratings


// ---------------------------------------------------------------------------
// MockupMeetingusInterface — the meeting overlay floated over the app for the
// opacity preview (OverlayMockup, which Settings › Overlay shows on its page).
// ---------------------------------------------------------------------------

// A button label or result line that changes on a click: Companion's text swap
// (150ms, 4px, 2px blur). Always ready, because these only ever change in
// answer to the user, never when a value arrives over IPC as the pane opens.

// LabelSwap in a box sized to its widest state, so a button whose label
// changes (Test Connection → Testing… → Connected) keeps one width instead of
// shoving what sits beside it. Every state renders invisibly in one grid cell.
// A spinner is a same-size blank in the sizers: a hidden .animate-spin still
// reads as "loading" to GenieModal's snapshot check.

// The same swap for a whole description that follows a switch beside it.
const DescriptionSwap: React.FC<{ id: string; children?: React.ReactNode }> = ({ id, children }) => (
    <SettingsMotionReady.Provider value={true}>
        <Presence kind="text" id={id} block>{children}</Presence>
    </SettingsMotionReady.Provider>
);

interface CustomSelectProps {
    label: string;
    value: string;
    options: MediaDeviceInfo[];
    onChange: (value: string) => void;
    placeholder?: string;
    /** Greys the control out and blocks the dropdown — used when the active
     *  local STT model doesn't accept this setting (see modelLanguageSupport). */
    disabled?: boolean;
    /** Optional right-aligned tag per option, keyed by deviceId. Used to mark
     *  Apple Speech languages as already installed vs downloaded on first use,
     *  so the wait is visible BEFORE a meeting starts rather than as a silent
     *  pause afterwards. Kept out of `label` because the label span truncates. */
    badges?: Record<string, string>;
}

const CustomSelect: React.FC<CustomSelectProps> = ({ label, value, options, onChange, placeholder = "Select device", disabled = false, badges }) => {
    return (
        <div className="meetingus-settings-select-card bg-bg-card rounded-xl p-4 border border-border-subtle">
            {label && (
                <div className="flex items-center gap-2 mb-3">
                    <label className="text-xs font-medium text-text-secondary uppercase tracking-wide truncate">{label}</label>
                </div>
            )}
            <MeetingSelect
                ariaLabel={label || placeholder}
                value={value}
                placeholder={placeholder}
                className="meetingus-settings-select meetingus-settings-select--block w-full"
                isDisabled={disabled}
                onChange={onChange}
                options={options.map((option) => ({
                    id: option.deviceId,
                    label: option.label || `Device ${option.deviceId.slice(0, 5)}...`,
                    badge: badges?.[option.deviceId] ?? null,
                }))}
            />
        </div>
    );
};

interface ProviderOption {
    id: string;
    label: string;
    badge?: string | null;
    desc: string;
    color: string;
    icon: React.ReactNode;
    /** Row carries an official brand mark, so its tile drops the per-provider
     *  tint and goes neutral — a mark in its own brand colours cannot sit on a
     *  coloured wash without reading as an accident. Monogram rows keep the
     *  tint, which is the only colour they have. */
    neutralTile?: boolean;
    /** Explicit tile classes, overriding both the tint and `neutralTile`. For a
     *  monogram that has to reproduce a specific brand treatment rather than a
     *  generic tint. */
    tileClassName?: string;
}

interface ProviderSelectProps {
    value: string;
    options: ProviderOption[];
    onChange: (value: string) => void;
}


const SETTINGS_SECTIONS = [
    { id: 'general', label: 'Appearance', Icon: Palette },
    { id: 'ai-providers', label: 'AI Providers', Icon: FlaskConical },
    { id: 'audio', label: 'Audio', Icon: Mic },
    { id: 'keybinds', label: 'Keyboard shortcuts', Icon: Keyboard },
] as const;
type SettingsTab = (typeof SETTINGS_SECTIONS)[number]['id'];
const visibleSettingsTab = (id: string): SettingsTab =>
    SETTINGS_SECTIONS.some((section) => section.id === id) ? id as SettingsTab : 'general';

interface SettingsOverlayProps {
    isOpen: boolean;
    onClose: () => void;
    initialTab?: string;
    /**
     * Bumped by App on every open request, including a repeat of the tab that
     * is already active. It is what makes the sync effect below re-assert
     * instead of bailing on an unchanged `initialTab`.
     */
    initialTabSeq?: number;
}

/**
 * Where each speech provider issues API keys. The "Get API Key" button reads
 * this; a provider missing from it used to render a link that did NOTHING when
 * clicked — soniox and nvidia_nim were both in that state — so the button is now
 * hidden unless there is somewhere to send the user.
 *
 * nvidia_nim points at the SPEECH catalogue rather than a settings page:
 * build.nvidia.com/settings/api-keys 404s (it returns the SPA's not-found
 * shell), and NVIDIA issues keys from a model card's "Generate API Key" button,
 * so /explore/speech is both a working URL and the right context for an ASR key.
 */

const SettingsOverlay: React.FC<SettingsOverlayProps> = ({
    isOpen,
    onClose,
    initialTab = 'general',
    initialTabSeq = 0,
}) => {
    const resolvedTheme = useResolvedTheme();
        const { t, lang, setLang } = useLanguage();
    const [activeTab, setActiveTab] = useState<SettingsTab>(() => visibleSettingsTab(initialTab));
    // In-window confirms only: see ConfirmDialog.tsx for why never confirm().
    const { confirm: askConfirm, dialog: confirmDialog } = useConfirmDialog();

    /* ---------------------------------------------------------------- */
    /* Section transition                                                */
    /* ---------------------------------------------------------------- */

    const panelKey = activeTab;
    const selectedTab = visibleSettingsTab(activeTab);

    /* The scroll container outlives the section swap, so without this a tab
       switched to from a scrolled position would open mid-page. Layout effect,
       not effect: reset before paint or the old offset flashes. */
    const panelScrollRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        if (panelScrollRef.current) panelScrollRef.current.scrollTop = 0;
    }, [panelKey]);

    // Sync active tab when modal opens
    useEffect(() => {
        if (isOpen && initialTab) {
            setActiveTab(visibleSettingsTab(initialTab));


        }
        /* `initialTabSeq` is in the deps on purpose: a repeat request for the
           tab that is ALREADY active must still re-assert, because the panel
           below it may own state of its own (Retrieval's Embedding/Reranker
           sub-tab) that the deep link is trying to reach. Without it the second
           click of a deep link did nothing at all. */
    }, [isOpen, initialTab, initialTabSeq]);

    /* Funnel: Plans & Billing came into view (plans_viewed), once each time.
       Set by the sidebar's Plans & Billing item, so the view says whether the
       person went there themselves or was sent there by a card or banner. */
    const plansFromSidebarRef = useRef(false);
    const plansInViewRef = useRef(false);
    const plansWasOpenRef = useRef(false);
    useEffect(() => {
        /* On the render Settings opens, activeTab can still hold the previous
           session's tab: the initialTab sync above switches it one render
           later. Judge that render by the tab Settings is opening on, so a
           stale Plans tab is not counted as a view. */
        const opening = isOpen && !plansWasOpenRef.current;
        plansWasOpenRef.current = isOpen;
        const tab = opening && initialTab ? initialTab : activeTab;
        const view = plansViewTransition(plansInViewRef.current, { open: isOpen, tab, fromSidebar: plansFromSidebarRef.current });
        const wasInView = plansInViewRef.current;
        plansInViewRef.current = isOpen && isPlansTab(tab);
        plansFromSidebarRef.current = false;
        if (view) {
            window.electronAPI?.funnelTrack?.('plans_viewed', view)?.catch?.(() => {});
            // plans_visit: what this visit does on the page, sent when it leaves.
            plansVisit.start(view.from, { visible: document.visibilityState !== 'hidden' && document.hasFocus() });
        } else if (wasInView && !plansInViewRef.current) {
            plansVisit.end();
        }
    }, [isOpen, activeTab, initialTab]);

    /* plans_visit: time counts only while the window is visible and in front,
       and a visit still open when the window goes away (quit, reload) is sent
       then. Focus as well as visibility: the launcher can run with background
       throttling off, and then a hidden window still reports "visible". */
    useEffect(() => {
        const onVisibility = () => plansVisit.visibility(document.visibilityState !== 'hidden' && document.hasFocus());
        const onGone = () => { plansVisit.end(); };
        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('focus', onVisibility);
        window.addEventListener('blur', onVisibility);
        window.addEventListener('pagehide', onGone);
        return () => {
            document.removeEventListener('visibilitychange', onVisibility);
            window.removeEventListener('focus', onVisibility);
            window.removeEventListener('blur', onVisibility);
            window.removeEventListener('pagehide', onGone);
            plansVisit.end();
        };
    }, []);

    const { shortcuts, updateShortcut, resetShortcuts, conflicts, globalShortcutsEnabled, setGlobalShortcutsEnabled } = useShortcuts();
    // Small badge shown next to a shortcut row when globalShortcut.register()
    // failed for it (another app/OS already owns that key combo). The
    // KeyRecorder right next to it is the fix — recording a new combo
    // re-registers and clears the flag.
    const renderShortcutConflictBadge = (actionId: keyof typeof shortcuts) => (
        conflicts.has(actionId) ? (
            <span
                className="settings-control-in flex items-center gap-1 text-[10px] font-medium text-amber-400 bg-amber-500/15 border border-amber-500/20 px-1.5 py-0.5 rounded-full shrink-0"
                title={t('Another app on your system is already using this shortcut. Record a new key combo to fix it.')}
            >
                <AlertCircle size={11} />
                {t('In use')}
            </span>
        ) : null
    );
    const [isUndetectable, setIsUndetectable] = useState(false);
    const [isMousePassthrough, setIsMousePassthrough] = useState(false);
    const [disguiseMode, setDisguiseMode] = useState<'terminal' | 'settings' | 'activity' | 'none'>('none');
    const [openOnLogin, setOpenOnLogin] = useState(false);
    const [quitOnCloseInUndetectableMode, setQuitOnCloseInUndetectableMode] = useState<boolean | null>(null);
    const [savingLauncherClosePreference, setSavingLauncherClosePreference] = useState(false);
    const [launcherClosePreferenceError, setLauncherClosePreferenceError] = useState<'load' | 'save' | null>(null);

    useEffect(() => {
        if (!isOpen || !(isWindows || isLinux)) return;
        let active = true;
        setQuitOnCloseInUndetectableMode(null);
        setLauncherClosePreferenceError(null);
        window.electronAPI?.getQuitWhenClosingWithoutTray?.()
            .then((enabled) => { if (active) setQuitOnCloseInUndetectableMode(enabled); })
            .catch(() => { if (active) setLauncherClosePreferenceError('load'); });
        return () => { active = false; };
    }, [isOpen]);

    const saveLauncherClosePreference = async () => {
        if (quitOnCloseInUndetectableMode === null || savingLauncherClosePreference) return;
        const enabled = !quitOnCloseInUndetectableMode;
        setSavingLauncherClosePreference(true);
        setLauncherClosePreferenceError(null);
        try {
            const saved = await window.electronAPI?.setQuitWhenClosingWithoutTray?.(enabled);
            if (saved) {
                setQuitOnCloseInUndetectableMode(enabled);
            } else {
                setLauncherClosePreferenceError('save');
            }
        } catch {
            setLauncherClosePreferenceError('save');
        } finally {
            setSavingLauncherClosePreference(false);
        }
    };
    // Windows-only. Defaults to true to match the main-process policy (unset ⟹
    // on), so the toggle doesn't flash off before the IPC read lands.
    const [shortcutGuard, setShortcutGuard] = useState(true);
    const [themeMode, setThemeMode] = useState<'system' | 'light' | 'dark'>('system');
    const [meetingInterfaceTheme, setMeetingInterfaceThemeState] = useState<MeetingInterfaceTheme>(getMeetingInterfaceTheme);


    const [verboseLogging, setVerboseLogging] = useState(false);
    // On unless the user turned it off; the main process is the source of truth.
    const [usageStatistics, setUsageStatistics] = useState(true);
    const [showVerboseToast, setShowVerboseToast] = useState(false);
    const verboseToastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
            const [ambientChatEnabled, setAmbientChatEnabled] = useState(false);
    const [autoAnswerEnabled, setAutoAnswerEnabled] = useState(false);
    // Auto Answer is Pro, or free with transcript sharing (autoAnswerAccess.ts).
    const [autoAnswerAccess, setAutoAnswerAccess] = useState<{ basis: 'pro' | 'sharing' | 'none'; uploads: boolean } | null>(null);
    // False in builds without the premium submodule: the Auto Answer rows are hidden.
    const [autoAnswerAvailable, setAutoAnswerAvailable] = useState(true);
    /** Bumped by the first turn-on: Intelligence scrolls to its Auto Answer section once, then resets it. */
            /** The first turn-on shows the conditions, then opens Intelligence › Auto Answer (Evin 2026-11-15).
     *  A per-install flag in this renderer's storage: losing it only shows the card again. */
                        const refreshAutoAnswerAccess = useCallback(() => {
        window.electronAPI?.getAutoAnswerAccess?.().then((a) => { if (a) { setAutoAnswerAvailable(a.available !== false); setAutoAnswerAccess({ basis: a.basis, uploads: a.uploads }); setAutoAnswerEnabled(a.enabled); } }).catch(() => { });
    }, []);
    /** The sharing switch: off → ask (consent dialog); on → the stop card (AutoAnswerStopSharingDialog),
     *  "Keep sharing" by default, for Pro and free alike (Evin 2026-11-15). */
                    const [meetingRetention, setMeetingRetention] = useState<'forever' | '7d' | '30d' | 'never'>('forever');
    const [codeVerification, setCodeVerification] = useState(false);

    useEffect(() => {
        if (!showVerboseToast) return;
        verboseToastTimerRef.current = setTimeout(() => setShowVerboseToast(false), 10000);
        return () => {
            if (verboseToastTimerRef.current) clearTimeout(verboseToastTimerRef.current);
        };
    }, [showVerboseToast]);

    // Close dropdown when clicking outside
    // Sync with global state changes
    useEffect(() => {
        if (isOpen) {


            // Fetch true initial state from main process
            window.electronAPI?.getUndetectable?.().then(setIsUndetectable).catch(() => { });
            window.electronAPI?.getOverlayMousePassthrough?.().then(setIsMousePassthrough).catch(() => { });
            window.electronAPI?.getDisguise?.().then(setDisguiseMode).catch(() => { });
            window.electronAPI?.getVerboseLogging?.().then(setVerboseLogging).catch(() => { });
            window.electronAPI?.getUsageStatistics?.().then((v) => setUsageStatistics(v !== false)).catch(() => { });
            window.electronAPI?.getAmbientChatEnabled?.().then(setAmbientChatEnabled).catch(() => { });
            window.electronAPI?.getAutoAnswerEnabled?.().then(setAutoAnswerEnabled).catch(() => { });
            refreshAutoAnswerAccess();
            window.electronAPI?.getCodeVerification?.().then((v) => setCodeVerification(v === true)).catch(() => { });
            window.electronAPI?.getMeetingRetention?.().then(setMeetingRetention).catch(() => { });
        }
    }, [isOpen]);



    useEffect(() => {
        if (window.electronAPI?.onUndetectableChanged) {
            const unsubscribe = window.electronAPI.onUndetectableChanged((newState: boolean) => {
                setIsUndetectable(newState);
            });
            return () => unsubscribe();
        }
    }, []);

    useEffect(() => {
        if (window.electronAPI?.onMeetingRetentionChanged) {
            const unsubscribe = window.electronAPI.onMeetingRetentionChanged(setMeetingRetention);
            return () => unsubscribe();
        }
    }, []);

    useEffect(() => {
        if (window.electronAPI?.onDisguiseChanged) {
            const unsubscribe = window.electronAPI.onDisguiseChanged((newMode: any) => {
                setDisguiseMode(newMode);
            });
            return () => unsubscribe();
        }
    }, []);

    useEffect(() => {
        if (window.electronAPI?.onOverlayMousePassthroughChanged) {
            const unsubscribe = window.electronAPI.onOverlayMousePassthroughChanged((enabled: boolean) => {
                setIsMousePassthrough(enabled);
            });
            return () => unsubscribe();
        }
    }, []);

    useEffect(() => {
        if (window.electronAPI?.onSttLanguageAutoDetected) {
            const unsubscribe = window.electronAPI.onSttLanguageAutoDetected((bcp47: string) => {
                setAutoDetectedLanguage(bcp47);
            });
            return () => unsubscribe();
        }
    }, []);

    const [showTranscript, setShowTranscript] = useState(() => {
        const stored = localStorage.getItem('meetingus_interviewer_transcript');
        return stored !== 'false';
    });

    // Recognition Language
    const [recognitionLanguage, setRecognitionLanguage] = useState('');
    const [selectedSttGroup, setSelectedSttGroup] = useState('');
    const [availableLanguages, setAvailableLanguages] = useState<Record<string, any>>({});
    const [autoDetectedLanguage, setAutoDetectedLanguage] = useState<string | null>(null);

    // Active STT provider — declared here (not with the rest of the STT
    // settings below) because the local-model language-capability effect and
    // memo that follow depend on it.
    const [sttProvider, setSttProvider] = useState<'none' | 'google' | 'groq' | 'openai' | 'deepgram' | 'elevenlabs' | 'azure' | 'ibmwatson' | 'soniox' | 'qwen' | 'nvidia_nim' | 'meetingus' | 'local-whisper' | 'apple-speech'>('none');

    // Declared here for the same reason sttProvider is: the NVIDIA
    // language-capability memo below reads it, and which languages that model
    // can recognise gates the recognition-language selector.
        // Deepgram / OpenAI transcription model (sttModelCatalog.ts), per provider.

    // Local model language capability (local-whisper provider only).
    // Per-model: which RECOGNITION_LANGUAGES keys the model accepts, whether
    // language is changeable at all, and whether accent/region variants mean
    // anything to it — computed main-side from each model's official docs
    // (electron/audio/whisper/modelLanguageSupport.ts) and attached to
    // local-whisper-get-models. Combined with the live channel config to
    // restrict/grey the Language and Accent/Region selects below.
    const [localModelSupport, setLocalModelSupport] = useState<Record<string, {
        name: string;
        support: { languageSelectable: boolean; accentSelectable: boolean; allowedLanguageKeys: string[] };
    }> | null>(null);

    // Apple Speech locale availability (macOS 26+). Apple transcribes 45
    // locales, but only 14 of Meetingus's 30 language entries map to one — the
    // other 20 fail at meeting start with "does not support language X". This
    // restricts the list to what Apple can actually do and marks the rest as a
    // first-use download, so the wait is visible before a meeting rather than
    // as an unexplained pause during one.
    const [appleSpeechLocales, setAppleSpeechLocales] = useState<{
        available: boolean; supported: string[]; installed: string[]; reserved: string[]; maxReserved: number;
    } | null>(null);
        // Live asset download started from Settings. Apple reports a 0..1 fraction
    // and no transfer size, so the bar is a percentage — there is no MB figure
    // to show (Progress.totalUnitCount is 1, not bytes).
    const [appleInstall, setAppleInstall] = useState<{ locale: string; fraction: number } | null>(null);

    // AI Response Language
    const [aiResponseLanguage, setAiResponseLanguage] = useState('English');
    const [availableAiLanguages, setAvailableAiLanguages] = useState<any[]>([]);

    // Overlay Opacity state
    const [overlayOpacity, setOverlayOpacity] = useState<number>(() => {
        const stored = localStorage.getItem('meetingus_overlay_opacity');
        const parsed = stored ? parseFloat(stored) : NaN;
        // Treat missing value or the old default (0.65) as "not user-set"
        const isUserSet = Number.isFinite(parsed) && parsed !== OVERLAY_OPACITY_DEFAULT;
        return isUserSet ? clampOverlayOpacity(parsed) : getDefaultOverlayOpacity();
    });

    // When the theme changes and the user hasn't saved a custom value, reset to theme-aware default
    useEffect(() => {
        const stored = localStorage.getItem('meetingus_overlay_opacity');
        const parsed = stored ? parseFloat(stored) : NaN;
        const isUserSet = Number.isFinite(parsed) && parsed !== OVERLAY_OPACITY_DEFAULT;
        if (!isUserSet) {
            setOverlayOpacity(getDefaultOverlayOpacity());
        }
    }, [resolvedTheme]);


    // Live preview state — true while the user is holding down the slider
    const [isPreviewingOpacity, setIsPreviewingOpacity] = useState(false);
    const [previewOverlayOpacity, setPreviewOverlayOpacity] = useState(overlayOpacity);

    // Ref to hold the latest opacity value without triggering renders during drag
    const latestOpacityRef = React.useRef(overlayOpacity);


    // Bug fix #3: keep latestOpacityRef in sync when overlayOpacity changes outside of a drag
    // (e.g. on first mount, or if another part of code updates it)
    useEffect(() => {
        latestOpacityRef.current = overlayOpacity;
        setPreviewOverlayOpacity(overlayOpacity);
    }, [overlayOpacity]);

    // Bug fix #3 (close-during-drag): if the overlay closes while the user is still dragging,
    // restore all DOM state so nothing is left in a broken state.
    useEffect(() => {
        if (!isOpen && isPreviewingOpacity) {
            stopPreviewingOpacity();
        }
    }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

    // The launcher window is created with `transparent: true` on every
    // platform (see createWindow() in WindowHelper.ts) so setLauncherOpacityPreview
    // can punch through it at runtime everywhere, not just macOS. Windows/Linux
    // have no vibrancy API, but stripping the native backgroundColor alone is
    // enough there to reveal the real desktop, so the DOM hide/restore below
    // runs on all platforms.
    const canPreviewTransparency = true;


    const stopPreviewingOpacity = () => {
        if (canPreviewTransparency) {
            // Direct DOM restoration
            document.body.classList.remove('disable-transitions');
            const backdrop = document.querySelector<HTMLElement>('.meetingus-settings-backdrop');
            const wrapper = document.getElementById('settings-panel-wrapper');
            const panel = document.getElementById('settings-panel');
            const card = document.getElementById('opacity-slider-card');
            const launcher = document.getElementById('launcher-container');
            const globalSurfaces = document.querySelectorAll('[data-opacity-preview-surface]');

            if (backdrop) {
                backdrop.style.backgroundColor = '';
                backdrop.style.backdropFilter = '';
                backdrop.style.transition = '';
            }
            if (wrapper) {
                wrapper.style.backgroundColor = '';
                wrapper.style.border = '';
                wrapper.style.boxShadow = '';
            }
            if (panel) {
                panel.style.visibility = '';
            }
            if (launcher) {
                launcher.style.visibility = '';
            }
            globalSurfaces.forEach((el) => {
                (el as HTMLElement).style.visibility = '';
            });

            if (card) {
                card.style.visibility = '';
                card.style.position = '';
                card.style.zIndex = '';
            }

            // Restore launcher vibrancy/background — must run on every exit
            // path (drag release, Settings closing mid-drag, pointer-up
            // outside the window), all of which funnel through this one
            // function.
            window.electronAPI?.setLauncherOpacityPreview?.(false);
        }

        const mockup = document.getElementById('settings-mockup-wrapper');
        if (mockup) {
            // Bug fix #4: restore mockup to hidden (opacity 0) rather than leaving it visible
            mockup.style.opacity = '0';
        }

        setIsPreviewingOpacity(false);
        // Sync final dragged value back to React state (persists to localStorage + IPC via useEffect)
        setOverlayOpacity(latestOpacityRef.current);
        setPreviewOverlayOpacity(latestOpacityRef.current);
    };

    useEffect(() => {
        // Only persist to localStorage here. IPC is handled real-time in handleOpacityChange
        // to avoid a redundant extra call 150ms after every drag ends.
        const timeoutId = setTimeout(() => {
            localStorage.setItem('meetingus_overlay_opacity', String(overlayOpacity));
        }, 150);
        return () => clearTimeout(timeoutId);
    }, [overlayOpacity]);

    useEffect(() => {
        const loadLanguages = async () => {
            if (window.electronAPI?.getRecognitionLanguages) {
                const langs = await window.electronAPI.getRecognitionLanguages();
                setAvailableLanguages(langs);

                // Load stored preference or auto-detect
                const storedStt = await window.electronAPI.getSttLanguage();
                let currentLangKey = storedStt;

                if (!currentLangKey) {
                    const systemLocale = navigator.language;
                    // Try to find exact match or primary match
                    const match = Object.entries(langs).find(([_, config]: [string, any]) =>
                        config.bcp47 === systemLocale ||
                        config.iso639 === systemLocale ||
                        (config.alternates && config.alternates.includes(systemLocale))
                    );

                    currentLangKey = match ? match[0] : 'english-us';

                    // Save the auto-detected default
                    if (window.electronAPI?.setRecognitionLanguage) {
                        window.electronAPI.setRecognitionLanguage(currentLangKey);
                    }
                }

                setRecognitionLanguage(currentLangKey);

                // Initialize Group based on current language
                if (langs[currentLangKey]) {
                    setSelectedSttGroup(langs[currentLangKey].group);
                } else {
                    setSelectedSttGroup('English');
                }
            }

            if (window.electronAPI?.getAiResponseLanguages) {
                const aiLangs = await window.electronAPI.getAiResponseLanguages();
                setAvailableAiLanguages(aiLangs);

                const storedAi = await window.electronAPI.getAiResponseLanguage();
                const available = aiLangs.some((item: { code: string }) => item.code === storedAi);
                setAiResponseLanguage(available ? storedAi : 'English');
            }
        };
        loadLanguages();
    }, []);

    const handleAiLanguageChange = async (key: string) => {
        if (!key) return;
        const previous = aiResponseLanguage;
        setAiResponseLanguage(key); // Optimistic update
        try {
            if (window.electronAPI?.setAiResponseLanguage) {
                const result = await window.electronAPI.setAiResponseLanguage(key);
                if (result && !result.success) {
                    // Rollback on explicit failure
                    setAiResponseLanguage(previous);
                    console.error('[Settings] Failed to set AI response language:', result.error);
                }
            }
        } catch (err) {
            // Rollback on exception
            setAiResponseLanguage(previous);
            console.error('[Settings] Exception setting AI response language:', err);
        }
    };

    // Load per-model language capability whenever the local provider is
    // active. The channel config is ALSO pushed live by LocalWhisperModelPanel
    // via onModelConfigChanged (the panel and these selects are on the same
    // Settings page), so a model swap re-restricts the selects immediately.
    useEffect(() => {
        if (sttProvider !== 'local-whisper') return;
        let cancelled = false;
        (async () => {
            try {
                const [modelsRes, cfgRes] = await Promise.all([
                    window.electronAPI?.localWhisperGetModels?.(),
                    window.electronAPI?.localWhisperGetChannelConfig?.(),
                ]);
                if (cancelled) return;
                if (modelsRes?.models) {
                    const map: Record<string, { name: string; support: any }> = {};
                    for (const m of modelsRes.models) {
                        if (m?.id && m.languageSupport) map[m.id] = { name: m.name ?? m.id, support: m.languageSupport };
                    }
                    setLocalModelSupport(map);
                }
            } catch (err) {
                console.error('[Settings] Failed to load local model language capability:', err);
            }
        })();
        return () => { cancelled = true; };
    }, [sttProvider]);

    // Effective capability across the ACTIVE local model(s): in split mode the
    // one global language setting feeds BOTH channels, so the offered set is
    // the intersection of what mic and system models accept; accent stays
    // enabled if ANY active model consumes regional variants (harmless to the
    // others — they collapse variants to a plain language token).
    // null → no restriction (cloud providers, or capability not loaded yet).



    useEffect(() => {
        const off = window.electronAPI?.onAppleSpeechInstallProgress?.((d) => {
            setAppleInstall((cur) => (cur && cur.locale === d.locale ? { ...cur, fraction: d.fraction } : cur));
        });
        return () => { off?.(); };
    }, []);

    useEffect(() => {
        if (sttProvider !== 'apple-speech') return;
        let cancelled = false;
        window.electronAPI?.getAppleSpeechLocales?.()
            .then((r) => { if (!cancelled) setAppleSpeechLocales(r); })
            .catch(() => { if (!cancelled) setAppleSpeechLocales(null); });
        return () => { cancelled = true; };
    }, [sttProvider]);

    /** bcp47 -> lower-case, so es-ES and es-es compare equal. */

    // Feeds the same allowedLanguageKeySet the local/NVIDIA gates use, so the
    // unsupported entries disappear from both selects with no new plumbing.

    /** bcp47 of the currently selected recognition language, if resolvable. */



    /**
     * Apple allocates at most `maxReserved` (5) locales per app and an install
     * takes a slot permanently, so a sixth download fails with "Too many
     * allocated locales, 5 maximum". Releasing is the only way back and it
     * PURGES the asset, so the user is shown the limit and picks what to give
     * up rather than having a language deleted silently to make room.
     */


    /** Per-variant and per-group install badges for the two language selects. */

    // NVIDIA speech models are per-language deployments: the Vietnamese build
    // serves vi-VN and nothing else, and the streaming English ones serve en-US
    // only. Offering the full language list under them would let a user pick a
    // language the selected model cannot recognise. Derived from each model's
    // documented locales — see allowedLanguageKeysForNvidiaModel.

    // Language keys the active STT backend accepts. Unrestricted for cloud
    // providers; for local-whisper this is the active model's documented set.
    // Parakeet-only languages are hidden unless the active local model lists them.
    // Deepgram's English-only models (Nova-3 Medical, Nova-2 Meeting) answer
    // any other language, or `multi`, with a 400 — measured live 2026-09-26.
    // The multilingual ones refuse a few languages too (Nova-3 has no
    // Malayalam, Nova-2 none of the Indian languages but Hindi; 2026-10-16).


    // Helper to get unique groups (restricted to what the active model accepts)

    // The stored selection can name a language the newly-selected local model
    // doesn't support (the setting is global across providers and is NOT
    // rewritten when a model is picked). Display-only fallbacks: a locked
    // (English-only) model shows English / United States — which IS what the
    // pipeline does (the worker omits the language token for English-only
    // checkpoints) — while an unsupported pick on a selectable model keeps
    // showing the stored value alongside the warning hint below.
        // 'auto' is its own case, NOT an unsupported language. It only applies to a
    // model whose allowed keys leave 'auto' out (the English-only ones, which
    // transcribe English regardless), so the honest message is "auto-detect
    // is unavailable, English is used" — not "your language isn't supported".
    // Nemotron lists 'auto' (its own Auto prompt, NEMOTRON_AUTO_LANG_ID).
            // A Parakeet-only language picked under Parakeet stays stored after the user
    // moves to a backend that never lists it. Other local models are covered by
    // storedLanguageUnsupported (their allowed keys exclude these languages).
        // An English-only Deepgram model is locked to English the same way: its
    // session always sends English (DeepgramStreamingSTT.connectLanguage), so
    // an Auto or non-English stored choice shows as the English it gets —
    // not as an empty placeholder with nothing in the list to match.
        // A multilingual Deepgram model sends `multi` for a stored language it has
    // no model for (DeepgramStreamingSTT.connectLanguage), so that is shown as
    // the Auto Detect it gets rather than a value missing from the list.
    // Soniox does the same for a language it refuses (Nepali), and the Meetingus
    // API relay turns that refusal into auto-detect.

    // Helper to get variants for current group



    // Sync transcript setting
    useEffect(() => {
        const handleStorage = () => {
            const stored = localStorage.getItem('meetingus_interviewer_transcript');
            setShowTranscript(stored !== 'false');
        };
        window.addEventListener('storage', handleStorage);
        return () => window.removeEventListener('storage', handleStorage);
    }, []);

    useEffect(() => {
        // Listen on both `storage` (same-window) and the IPC broadcast (cross-window)
        // so the settings pane reflects the active theme regardless of which window
        // changed it. See ipcHandlers.ts `interface-theme:set` for the relay.
        const handleStorage = () => {
            setMeetingInterfaceThemeState(getMeetingInterfaceTheme());
        };
        window.addEventListener('storage', handleStorage);
        const unsubscribeIpc = window.electronAPI?.onMeetingInterfaceThemeChanged?.((theme) => {
            const valid: MeetingInterfaceTheme[] = ['default', 'liquid-glass', 'modern', 'lavender'];
            if (valid.includes(theme as MeetingInterfaceTheme)) {
                setMeetingInterfaceThemeState(theme as MeetingInterfaceTheme);
            }
        });
        return () => {
            window.removeEventListener('storage', handleStorage);
            unsubscribeIpc?.();
        };
    }, []);

    // Theme Handlers
    const handleSetTheme = async (mode: 'system' | 'light' | 'dark') => {
        setThemeMode(mode);
        if (window.electronAPI?.setThemeMode) {
            await window.electronAPI.setThemeMode(mode);
        }
    };

    // Audio Settings
    const [inputDevices, setInputDevices] = useState<MediaDeviceInfo[]>([]);
    const [outputDevices, setOutputDevices] = useState<MediaDeviceInfo[]>([]);
    const [selectedInput, setSelectedInput] = useState('');
    const [selectedOutput, setSelectedOutput] = useState('');
    const [micLevel, setMicLevel] = useState(0);
    // System-audio half of the pre-meeting check (UX4). The mic meter alone only
    // proves we can hear the USER; this one proves we are capturing the other
    // side of the call, which is the half that silently fails (permission not
    // granted, no loopback device, tap init refused).
    const [systemAudioLevel, setSystemAudioLevel] = useState(0);
    const [systemAudioError, setSystemAudioError] = useState<string | null>(null);
    // Which way each meter last moved. A level meter rises at once and falls
    // slowly (attack / release); one 100ms ease both ways made the bars jitter
    // on every update instead of reading as a level.
    const [micFalling, setMicFalling] = useState(false);
    const [systemFalling, setSystemFalling] = useState(false);
    // True for the length of the test tone, so Test Sound shows it is playing.
    const [testSoundPlaying, setTestSoundPlaying] = useState(false);
    const testSoundTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const [useExperimentalSck, setUseExperimentalSck] = useState(false);
    // Most-recent device fallback notice. Populated by main process via
    // 'device-selection-applied' IPC when the saved device couldn't be opened
    // and the audio pipeline silently fell back to the system default.
    const [deviceFallbackNotice, setDeviceFallbackNotice] = useState<{
        kind: 'input' | 'output';
        requested: string | null;
        actual: string | null;
        reason?: string;
    } | null>(null);



    /**
     * Commit a speech-model choice.
     *
     * Optimistic, then REVERTED if the write did not land. set-nvidia-nim-stt-model
     * answers {success:false} for an unsupported id and for a degraded credential
     * store (refuseWriteWhileDegraded), and the previous version neither awaited a
     * result nor caught a rejection — so a refused write left the UI showing a model
     * the next session would not load, with an unhandled rejection in the console.
     */

    /** Groq's Whisper model (groqSttModel), saved like the others. */

    /** Same contract as selectNvidiaNimSttModel: optimistic, reverted if the
     *  write did not land (unsupported id, degraded credential store). */








    // Load stored credentials on mount







    useEffect(() => {
        if (isOpen) {
            // Load detectable status
            if (window.electronAPI?.getUndetectable) {
                window.electronAPI.getUndetectable().then(setIsUndetectable);
            }
            if (window.electronAPI?.getOpenAtLogin) {
                window.electronAPI.getOpenAtLogin().then(setOpenOnLogin);
            }
            if (isWindows && window.electronAPI?.getStealthShortcutGuard) {
                window.electronAPI.getStealthShortcutGuard().then(setShortcutGuard).catch(() => { });
            }
            if (window.electronAPI?.getThemeMode) {
                window.electronAPI.getThemeMode().then(({ mode }) => setThemeMode(mode));
            }

            // Load settings
            const loadDevices = async () => {
                try {
                    const [inputs, outputs] = await Promise.all([
                        // @ts-ignore
                        window.electronAPI?.getInputDevices() || Promise.resolve([]),
                        // @ts-ignore
                        window.electronAPI?.getOutputDevices() || Promise.resolve([])
                    ]);

                    // Map to shape compatible with CustomSelect (which expects MediaDeviceInfo-like objects)
                    const formatDevices = (devs: any[]) => devs.map(d => ({
                        deviceId: d.id,
                        label: d.name,
                        kind: 'audioinput' as MediaDeviceKind,
                        groupId: '',
                        toJSON: () => d
                    }));

                    setInputDevices(formatDevices(inputs));
                    setOutputDevices(formatDevices(outputs));

                    // Load saved preferences
                    const savedInput = localStorage.getItem('preferredInputDeviceId');
                    const savedOutput = localStorage.getItem('preferredOutputDeviceId');

                    if (savedInput && inputs.find((d: any) => d.id === savedInput)) {
                        setSelectedInput(savedInput);
                    } else if (inputs.length > 0 && !selectedInput) {
                        setSelectedInput(inputs[0].id);
                    } else if (inputs.length === 0 && !selectedInput) {
                        // Renderer-capture fallback (Windows without the native
                        // module, Linux): device enumeration is unavailable, but
                        // the default microphone still opens through
                        // getUserMedia. Start the settings audio test against it
                        // instead of waiting for a device id that never arrives.
                        setSelectedInput('default');
                    }

                    if (savedOutput && outputs.find((d: any) => d.id === savedOutput)) {
                        setSelectedOutput(savedOutput);
                    } else if (outputs.length > 0 && !selectedOutput) {
                        setSelectedOutput(outputs[0].id);
                    }
                } catch (e) {
                    console.error("Error loading native devices:", e);
                }
            };
            loadDevices();

            // Load Experimental SCK pref
            const savedSck = localStorage.getItem('useExperimentalSckBackend') === 'true';
            setUseExperimentalSck(savedSck);

        }
    }, [isOpen, selectedInput, selectedOutput]); // Re-run if isOpen changes, or if selected devices are cleared

    /* General's switches, theme and disguise lock are read over IPC every time
       Settings opens (the load effects above). Until those reads have landed, a
       change is the pane loading, not news, and must not play a swap — the
       Detectable row would announce "Undetectable" on open. Declared after the
       load effects so its reads queue behind theirs; flips one tick after they
       settle (useMotionReadyAfter's reason) and re-arms on close, because this
       component outlives the modal. */
    const [generalMotionReady, setGeneralMotionReady] = useState(false);
    useEffect(() => {
        if (!isOpen) { setGeneralMotionReady(false); return; }
        let live = true;
        let timer: ReturnType<typeof setTimeout> | undefined;
        Promise.allSettled([
            window.electronAPI?.getUndetectable?.(),
            window.electronAPI?.getThemeMode?.(),
        ]).then(() => { if (live) timer = setTimeout(() => { if (live) setGeneralMotionReady(true); }, 0); });
        return () => { live = false; clearTimeout(timer); };
    }, [isOpen]);

    // Listen for device-selection-applied so the user can see when their saved
    // device couldn't be opened and audio fell back to the system default.
    // Pre-fix this was silent: settings showed "AirPods" selected but capture
    // was actually using the built-in mic, leaving users to wonder why their
    // device choice "doesn't work".
    useEffect(() => {
        if (!window.electronAPI?.onDeviceSelectionApplied) return;
        const unsubscribe = window.electronAPI.onDeviceSelectionApplied((payload) => {
            if (payload.fellBack) {
                setDeviceFallbackNotice({
                    kind: payload.kind,
                    requested: payload.requested,
                    actual: payload.actual,
                    reason: payload.reason,
                });
            } else {
                // Successful apply for this kind — clear any stale notice that
                // pointed at the same channel.
                setDeviceFallbackNotice(prev =>
                    prev && prev.kind === payload.kind ? null : prev
                );
            }
        });
        return unsubscribe;
    }, []);

    // Use the native mic test path so device IDs stay consistent with the meeting runtime.
    // Guard: only start when selectedInput is populated (loadDevices sets it after device enum).
    //
    // Mic-indicator discipline: the user expects the orange macOS menu-bar mic
    // indicator to be OFF outside an active meeting OR an explicit Settings >
    // Audio session. The cleanup below guarantees that ANY transition out of
    // the audio-test state (tab switch, settings close, device list cleared,
    // selectedInput flipping to empty during a device-list refresh) tears the
    // native capture down — never leaving a dangling mic-test capture that
    // would keep the indicator lit after the user thinks they left the panel.
    useEffect(() => {
        const shouldRun = isOpen && activeTab === 'audio' && !!selectedInput;

        if (shouldRun) {
            let lastMic = 0;
            let lastSystem = 0;
            const unsubscribe = window.electronAPI?.onAudioTestLevel?.((level) => {
                const next = Math.max(0, Math.min(100, level * 100));
                setMicFalling(next < lastMic);
                lastMic = next;
                setMicLevel(next);
            });

            // The main process probes system audio in PARALLEL with the mic for the
            // duration of the same test, so both meters are driven by the one
            // startAudioTest() call below — there is no separate start/stop to make.
            const unsubscribeSystemLevel = window.electronAPI?.onAudioTestSystemLevel?.((level) => {
                setSystemAudioError(null);
                const next = Math.max(0, Math.min(100, level * 100));
                setSystemFalling(next < lastSystem);
                lastSystem = next;
                setSystemAudioLevel(next);
            });
            // A system-audio failure is reported, never left as a flat bar. A silent
            // zero reads as "quiet" when it actually means the tap could not start,
            // which is precisely the confusion this meter exists to remove.
            const unsubscribeSystemError = window.electronAPI?.onAudioTestSystemError?.((message) => {
                setSystemAudioLevel(0);
                setSystemAudioError(message || 'System audio could not be captured.');
            });

            window.electronAPI?.startAudioTest(selectedInput).catch((error) => {
                console.error("Error starting native microphone test:", error);
                setMicLevel(0);
            });

            return () => {
                unsubscribe?.();
                unsubscribeSystemLevel?.();
                unsubscribeSystemError?.();
                window.electronAPI?.stopAudioTest?.().catch((error) => {
                    console.error("Error stopping native microphone test:", error);
                });
                setMicLevel(0);
                setSystemAudioLevel(0);
                setSystemAudioError(null);
            };
        }

        // Guard ran false on this pass (tab switch, settings close, or
        // selectedInput cleared). If a previous render started a test, the
        // backend audioTestCapture may still be running — explicitly stop it
        // here so the mic indicator turns off even if React skips the prior
        // cleanup (StrictMode double-effect, race during device-list refresh,
        // etc.). This is idempotent on the backend (`stopAudioTest` no-ops on
        // a null audioTestCapture).
        window.electronAPI?.stopAudioTest?.().catch((error) => {
            console.error("Error stopping native microphone test (guard=false):", error);
        });
        setMicLevel(0);
        // Reset the system meter on the same guard-false path as the mic one, or a
        // stale level/error from a previous test survives a tab switch.
        setSystemAudioLevel(0);
        setSystemAudioError(null);
    }, [isOpen, activeTab, selectedInput]);

    // Interface Opacity (Stealth Mode), shown on Settings › Overlay. Held, it
    // hides Settings and floats the overlay over the real desktop
    // (startPreviewingOpacity); it is built here because that preview, and
    // the commit on release, are Settings' own state.

    return (
        <>
            {confirmDialog}
            {/* The first-run guide's Settings steps (7, and 14), while Settings is open. */}
            <Modal>
                <Modal.Backdrop
                    className="meetingus-settings-backdrop"
                    isOpen={isOpen}
                    isDismissable={!isPreviewingOpacity}
                    isKeyboardDismissDisabled={isPreviewingOpacity}
                    onOpenChange={(open) => { if (!open) onClose(); }}
                >
                    <Modal.Container className="meetingus-settings-container">
                        <Modal.Dialog id="settings-panel-wrapper" className="meetingus-settings-dialog">
                        <div
                            id="settings-panel"
                            className="meetingus-settings-panel"
                            style={{ visibility: isPreviewingOpacity ? 'hidden' : undefined }}
                        >
                            <Modal.Header className="meetingus-settings-header">
                                <Modal.Heading>{t('Settings')}</Modal.Heading>
                                <Modal.CloseTrigger aria-label={t('Close')} />
                            </Modal.Header>
                        <Tabs
                            className="meetingus-settings-tabs"
                            variant="secondary"
                            selectedKey={selectedTab}
                            onSelectionChange={(id) => { if (typeof id === 'string') setActiveTab(visibleSettingsTab(id)); }}
                        >
                            <Tabs.ListContainer className="meetingus-settings-nav">
                                <Tabs.List aria-label={t('Settings')}>
                                    {SETTINGS_SECTIONS.map(({ id, label, Icon }) => (
                                        <Tabs.Tab key={id} id={id}>
                                            <Icon size={15} aria-hidden="true" />
                                            {t(label)}
                                            <Tabs.Indicator />
                                        </Tabs.Tab>
                                    ))}
                                </Tabs.List>
                            </Tabs.ListContainer>
                            <Tabs.Panel id={selectedTab} className="meetingus-settings-tab-panel">

                        {/* Content */}
                        {/* `overflow-anchor: none` — scroll anchoring defaults to
                            `auto` on a scroll container, so when content above the
                            viewport changes height Chromium silently adjusts
                            scrollTop to compensate. Mid-animation it does that
                            repeatedly, producing micro-jumps that read as choppy
                            and are independent of frame rate. Plans & Billing
                            animates whole regions in and out; this stops the
                            browser fighting it. */}
                        <Modal.Body ref={panelScrollRef} className="meetingus-settings-main flex-1 overflow-y-auto relative" style={{ overflowAnchor: 'none' }}>
                            <ErrorBoundary key={panelKey} context={`Settings · ${panelKey}`}>
                            {activeTab === 'general' && (
                                <SettingsMotionReady.Provider value={generalMotionReady}>
                                <div className="space-y-6">
                                    <div className="space-y-4">
                                        <div>
                                            <Card className="meetingus-settings-card">
                                                {/* Detectable / Undetectable */}
                                                <div className="meetingus-settings-row-main">
                                                    <div className="meetingus-settings-row-label">
                                                        <div className="meetingus-settings-row-icon">
                                                            {/* The row's state, in all three places it shows: the glyph
                                                                cross-fades, title and sentence swap (Presence). */}
                                                            <Presence kind="icon" id={isUndetectable ? 'undetectable' : 'detectable'} slotClassName="w-5 h-5">
                                                            {isUndetectable ? (
                                                                <svg
                                                                    width="20"
                                                                    height="20"
                                                                    viewBox="0 0 24 24"
                                                                    fill="none"
                                                                    stroke="currentColor"
                                                                    strokeWidth="2"
                                                                    strokeLinecap="round"
                                                                    strokeLinejoin="round"
                                                                >
                                                                    <path d="M12 2a8 8 0 0 0-8 8v12l3-3 2.5 2.5L12 19l2.5 2.5L17 19l3 3V10a8 8 0 0 0-8-8z" fill="currentColor" stroke="currentColor" />
                                                                    <path d="M9 10h.01" stroke="var(--bg-item-surface)" strokeWidth="2.5" />
                                                                    <path d="M15 10h.01" stroke="var(--bg-item-surface)" strokeWidth="2.5" />
                                                                </svg>
                                                            ) : (
                                                                <Ghost size={20} />
                                                            )}
                                                            </Presence>
                                                        </div>
                                                        <div>
                                                            <h3 className="settings-title text-text-primary">
                                                                <Presence kind="text" id={isUndetectable ? 'undetectable' : 'detectable'}>
                                                                    {isUndetectable ? t('Undetectable') : t('Detectable')}
                                                                </Presence>
                                                            </h3>
                                                            <p className="text-xs text-text-secondary mt-0.5">
                                                                <Presence kind="text" id={isUndetectable ? 'undetectable' : 'detectable'}>
                                                                    {isUndetectable ? t('Meetingus is currently undetectable by screen-sharing.') : t('Meetingus is currently detectable by screen-sharing.')}
                                                                </Presence>
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <SettingsToggle
                                                        checked={isUndetectable}
                                                        label={t('Undetectable mode')}
                                                        onChange={() => {
                                                            const newState = !isUndetectable;
                                                            setIsUndetectable(newState);
                                                            window.electronAPI?.setUndetectable(newState);
                                                            // Analytics: Undetectable Mode Toggle
                                                            analytics.trackModeSelected(newState ? 'undetectable' : 'overlay');
                                                        }}
                                                        className={isUndetectable ? 'bg-accent-primary border border-transparent' : 'bg-bg-toggle-switch border border-border-muted'}
                                                    />
                                                </div>

                                                {(isWindows || isLinux) && (
                                                    <div className="meetingus-settings-row-main">
                                                        <div className="meetingus-settings-row-label">
                                                            <div className="meetingus-settings-row-icon">
                                                                <AppWindow size={20} aria-hidden="true" />
                                                            </div>
                                                            <div className="min-w-0">
                                                                <h3 className="settings-title text-text-primary">{t('Keep running when closed')}</h3>
                                                                <p className="text-xs text-text-secondary mt-0.5">
                                                                    {t('In Undetectable mode, closing hides Meetingus. Bring it back with {keys}.')
                                                                        .replace('{keys}', (shortcuts.toggleVisibility ?? []).join('+') || t('the Toggle Visibility shortcut'))}
                                                                </p>
                                                                {launcherClosePreferenceError && (
                                                                    <p role="status" className="text-xs text-red-400 mt-0.5">
                                                                        {launcherClosePreferenceError === 'load'
                                                                            ? t('Could not load the launcher close setting.')
                                                                            : t('Could not save the launcher close setting.')}
                                                                    </p>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <SettingsToggle
                                                            checked={quitOnCloseInUndetectableMode === false}
                                                            label={t('Keep running when closed')}
                                                            disabled={quitOnCloseInUndetectableMode === null || savingLauncherClosePreference}
                                                            onChange={saveLauncherClosePreference}
                                                        />
                                                    </div>
                                                )}

                                                {/* Open at Login */}
                                                <div className="meetingus-settings-row-main">
                                                    <div className="meetingus-settings-row-label">
                                                        <div className="meetingus-settings-row-icon">
                                                            <Power size={20} />
                                                        </div>
                                                        <div>
                                                            <h3 className="settings-title text-text-primary">{t('Open Meetingus when you log in')}</h3>
                                                            <p className="text-xs text-text-secondary mt-0.5">{t('Meetingus will open automatically when you log in to your computer')}</p>
                                                        </div>
                                                    </div>
                                                    <SettingsToggle
                                                        checked={openOnLogin}
                                                        label={t('Open Meetingus when you log in')}
                                                        onChange={() => {
                                                            const newState = !openOnLogin;
                                                            setOpenOnLogin(newState);
                                                            window.electronAPI?.setOpenAtLogin(newState);
                                                        }}
                                                        className={openOnLogin ? 'bg-accent-primary border border-transparent' : 'bg-bg-toggle-switch border border-border-muted'}
                                                    />
                                                </div>




                                                {/* Theme */}
                                                <div className="meetingus-settings-row-main meetingus-settings-choice-row">
                                                    <div className="meetingus-settings-row-label">
                                                        <div className="meetingus-settings-row-icon">
                                                            <Palette size={20} />
                                                        </div>
                                                        <div>
                                                            <h3 className="settings-title text-text-primary">{t('Theme')}</h3>
                                                            <p className="text-xs text-text-secondary mt-0.5">{t('Customize how Meetingus looks on your device')}</p>
                                                        </div>
                                                    </div>

                                                    {/* Theme, Language and the Check and Export buttons (and
                                                        Settings › Overlay's style picker) share px-2.5 +
                                                        min-w-[105px], so they match. 105px holds the widest label
                                                        each can show in English: Theme "System" with its icon
                                                        (104.9px, icon at gap-1.5) and Check's "Up to date"
                                                        (104.4px), so no state resizes them. A longer label
                                                        ("Liquid Glass") still grows. */}
                                                    <MeetingSelect
                                                        ariaLabel={t('Theme')}
                                                        value={themeMode}
                                                        className="meetingus-settings-select"
                                                        onChange={(value) => { void handleSetTheme(value as 'system' | 'light' | 'dark'); }}
                                                        selectedIcon={
                                                            themeMode === 'light' ? <Sun size={14} /> : themeMode === 'dark' ? <Moon size={14} /> : <Monitor size={14} />
                                                        }
                                                        options={[
                                                            { id: 'system', label: t('System'), icon: <Monitor size={14} /> },
                                                            { id: 'light', label: t('Light'), icon: <Sun size={14} /> },
                                                            { id: 'dark', label: t('Dark'), icon: <Moon size={14} /> },
                                                        ]}
                                                    />
                                                </div>

                                                {/* Language */}
                                                <div className="meetingus-settings-row-main meetingus-settings-choice-row">
                                                    <div className="meetingus-settings-row-label">
                                                        <div className="meetingus-settings-row-icon">
                                                            <Globe size={20} />
                                                        </div>
                                                        <div>
                                                            <h3 className="settings-title text-text-primary">{t('Language')}</h3>
                                                            <p className="text-xs text-text-secondary mt-0.5">{t('Interface language for Meetingus')}</p>
                                                        </div>
                                                    </div>

                                                    <MeetingSelect
                                                        ariaLabel={t('Language')}
                                                        value={lang}
                                                        className="meetingus-settings-select meetingus-settings-select--wide"
                                                        onChange={(code) => setLang(code as typeof lang)}
                                                        selectedIcon={<Languages size={14} />}
                                                        options={(['en', 'zh', 'ru', 'uz'] as const).map((code) => ({
                                                            id: code,
                                                            label: LANG_NATIVE_NAMES[code],
                                                        }))}
                                                    />
                                                </div>

                                            </Card>



                                        </div>

                                    </div>


                                </div>
                                </SettingsMotionReady.Provider>
                            )}

                            {activeTab === 'ai-providers' && (
                                <AIProvidersSettings
                                    onNavigate={(tab) => setActiveTab(visibleSettingsTab(tab))}
                                    aiResponseLanguage={aiResponseLanguage}
                                    availableAiLanguages={availableAiLanguages}
                                    onSelectAiLanguage={handleAiLanguageChange}
                                />
                            )}

                            {activeTab === 'keybinds' && (
                                <div className="space-y-5 animated fadeIn select-text pb-4">
                                    <div className="flex items-start justify-between">
                                        <div>
                                            <h3 className="settings-heading text-text-primary mb-1">{t('Keyboard shortcuts')}</h3>
                                            <p className="text-xs text-text-secondary">{t('Meetingus works with these easy to remember commands.')}</p>
                                        </div>
                                        <MeetingButton variant="secondary" size="sm" className="mt-1" onPress={resetShortcuts}>
                                            <RotateCcw size={13} strokeWidth={2.5} />
                                            {t('Restore Default')}
                                        </MeetingButton>
                                    </div>

                                    {/* Issue #517: one switch to stop Meetingus claiming keys OS-wide.
                                        The card fill is what makes it a card in dark, where
                                        --border-subtle is transparent. */}
                                    <div className="flex items-center justify-between gap-4 px-4 py-3 rounded-xl border border-border-subtle bg-bg-card">
                                        <div>
                                            <h4 className="settings-title text-text-primary">{t('Global shortcuts')}</h4>
                                            <p className="text-xs text-text-secondary mt-0.5">
                                                <DescriptionSwap id={globalShortcutsEnabled ? 'global' : 'focused'}>
                                                    {globalShortcutsEnabled
                                                        ? t('Shortcuts work even when another app is focused.')
                                                        : t('Shortcuts work only while Meetingus is focused. Toggle Visibility stays global so you can always bring Meetingus back.')}
                                                </DescriptionSwap>
                                            </p>
                                        </div>
                                        <SettingsToggle
                                            checked={globalShortcutsEnabled}
                                            label={t('Global shortcuts')}
                                            onChange={() => setGlobalShortcutsEnabled(!globalShortcutsEnabled)}
                                            className={globalShortcutsEnabled ? 'bg-accent-primary border border-transparent' : 'bg-bg-toggle-switch border border-border-muted'}
                                        />
                                    </div>

                                    {/* Surfaces globalShortcut.register() failures in bulk — e.g. on
                                        Windows, another running app (screenshot tool, clipboard
                                        manager, IME) can silently claim a combo Meetingus wants,
                                        which otherwise looks like "the hotkey just doesn't work". */}
                                    {conflicts.size > 0 && (
                                        <div className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 settings-swap-in">
                                            <AlertCircle size={14} className="text-amber-400 shrink-0 mt-0.5" />
                                            <p className="text-xs text-amber-200/90 leading-snug">
                                                {t("Some shortcuts below (marked \"In use\") are claimed by another app on your system and won't fire. Record a new key combo for each to fix it.")}
                                            </p>
                                        </div>
                                    )}

                                    <div className="grid gap-6" data-settings-stagger>
                                        {/* General Category */}
                                        <div>
                                            <h4 className="settings-title text-text-primary mb-3">{t('General')}</h4>
                                            <div className="space-y-1">
                                                <div className="flex items-center justify-between py-1.5 group">
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-text-tertiary group-hover:text-text-primary transition-colors w-5 flex justify-center"><Eye size={14} /></span>
                                                        <span className="text-sm text-text-secondary font-medium group-hover:text-text-primary transition-colors">{t('Toggle Visibility')}</span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        {renderShortcutConflictBadge('toggleVisibility')}
                                                        <KeyRecorder
                                                            currentKeys={shortcuts.toggleVisibility}
                                                            onSave={(keys) => updateShortcut('toggleVisibility', keys)}
                                                        />
                                                    </div>
                                                </div>
                                                <div className="flex items-center justify-between py-1.5 group">
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-text-tertiary group-hover:text-text-primary transition-colors w-5 flex justify-center"><PointerOff size={14} /></span>
                                                        <span className="text-sm text-text-secondary font-medium group-hover:text-text-primary transition-colors">{t('Toggle Mouse Passthrough')}</span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        {renderShortcutConflictBadge('toggleMousePassthrough')}
                                                        <KeyRecorder
                                                            currentKeys={shortcuts.toggleMousePassthrough}
                                                            onSave={(keys) => updateShortcut('toggleMousePassthrough', keys)}
                                                        />
                                                    </div>
                                                </div>
                                                <div className="flex items-center justify-between py-1.5 group">
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-text-tertiary group-hover:text-text-primary transition-colors w-5 flex justify-center"><MessageSquare size={14} /></span>
                                                        <span className="text-sm text-text-secondary font-medium group-hover:text-text-primary transition-colors">{t('Process Screenshots')}</span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        {renderShortcutConflictBadge('processScreenshots')}
                                                        <KeyRecorder
                                                            currentKeys={shortcuts.processScreenshots}
                                                            onSave={(keys) => updateShortcut('processScreenshots', keys)}
                                                        />
                                                    </div>
                                                </div>
                                                <div className="flex items-center justify-between py-1.5 group">
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-text-tertiary group-hover:text-text-primary transition-colors w-5 flex justify-center"><Sparkles size={14} /></span>
                                                        <span className="text-sm text-text-secondary font-medium group-hover:text-text-primary transition-colors">{t('Capture Screen & Ask AI')}</span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        {renderShortcutConflictBadge('captureAndProcess')}
                                                        <KeyRecorder
                                                            currentKeys={shortcuts.captureAndProcess}
                                                            onSave={(keys) => updateShortcut('captureAndProcess', keys)}
                                                        />
                                                    </div>
                                                </div>
                                                <div className="flex items-center justify-between py-1.5 group">
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-text-tertiary group-hover:text-text-primary transition-colors w-5 flex justify-center"><Globe size={14} /></span>
                                                        <span className="text-sm text-text-secondary font-medium group-hover:text-text-primary transition-colors">{t('Capture Page (Browser)')}</span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        {renderShortcutConflictBadge('capturePage')}
                                                        <KeyRecorder
                                                            currentKeys={shortcuts.capturePage}
                                                            onSave={(keys) => updateShortcut('capturePage', keys)}
                                                        />
                                                    </div>
                                                </div>
                                                <div className="flex items-center justify-between py-1.5 group">
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-text-tertiary group-hover:text-text-primary transition-colors w-5 flex justify-center"><RotateCcw size={14} /></span>
                                                        <span className="text-sm text-text-secondary font-medium group-hover:text-text-primary transition-colors">{t('Reset / Cancel')}</span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        {renderShortcutConflictBadge('resetCancel')}
                                                        <KeyRecorder
                                                            currentKeys={shortcuts.resetCancel}
                                                            onSave={(keys) => updateShortcut('resetCancel', keys)}
                                                        />
                                                    </div>
                                                </div>
                                                <div className="flex items-center justify-between py-1.5 group">
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-text-tertiary group-hover:text-text-primary transition-colors w-5 flex justify-center"><Camera size={14} /></span>
                                                        <span className="text-sm text-text-secondary font-medium group-hover:text-text-primary transition-colors">{t('Take Screenshot')}</span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        {renderShortcutConflictBadge('takeScreenshot')}
                                                        <KeyRecorder
                                                            currentKeys={shortcuts.takeScreenshot}
                                                            onSave={(keys) => updateShortcut('takeScreenshot', keys)}
                                                        />
                                                    </div>
                                                </div>
                                                <div className="flex items-center justify-between py-1.5 group">
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-text-tertiary group-hover:text-text-primary transition-colors w-5 flex justify-center"><Crop size={14} /></span>
                                                        <span className="text-sm text-text-secondary font-medium group-hover:text-text-primary transition-colors">{t('Selective Screenshot')}</span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        {renderShortcutConflictBadge('selectiveScreenshot')}
                                                        <KeyRecorder
                                                            currentKeys={shortcuts.selectiveScreenshot}
                                                            onSave={(keys) => updateShortcut('selectiveScreenshot', keys)}
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Chat Category */}
                                        <div>
                                            <div className="mb-3">
                                                <h4 className="settings-title text-text-primary">{t('Chat')}</h4>
                                            </div>
                                            <div className="space-y-1">
                                                {[
                                                    { id: 'whatToAnswer', label: 'What to Answer', icon: <Sparkles size={14} /> },
                                                    { id: 'clarify', label: 'Clarify', icon: <MessageSquare size={14} /> },
                                                    { id: 'followUp', label: 'Follow Up', icon: <MessageSquare size={14} /> },
                                                    { id: 'dynamicAction4', label: 'Recap / Brainstorm', icon: <RefreshCw size={14} /> },
                                                    { id: 'answer', label: 'Speak', icon: <Mic size={14} /> },
                                                    { id: 'codeHint', label: 'Get Code Hint', icon: <Zap size={14} /> },
                                                    { id: 'brainstorm', label: 'Brainstorm Approaches', icon: <Zap size={14} /> },
                                                    { id: 'acceptSuggestion', label: 'Use Suggestion', icon: <CornerDownRight size={14} /> },
                                                    { id: 'scrollUp', label: 'Scroll Up', icon: <ArrowUp size={14} /> },
                                                    { id: 'scrollDown', label: 'Scroll Down', icon: <ArrowDown size={14} /> },
                                                    { id: 'scrollLeft', label: 'Scroll Left (code block)', icon: <ArrowLeft size={14} /> },
                                                    { id: 'scrollRight', label: 'Scroll Right (code block)', icon: <ArrowRight size={14} /> },
                                                    { id: 'focusInput', label: 'Toggle Stealth Typing', icon: <MessageSquare size={14} /> },
                                                ].map((item, i) => (
                                                    <div key={i} className="flex items-center justify-between py-1.5 group">
                                                        <div className="flex items-center gap-3">
                                                            <span className="text-text-tertiary group-hover:text-text-primary transition-colors w-5 flex justify-center">{item.icon}</span>
                                                            <span className="text-sm text-text-secondary font-medium group-hover:text-text-primary transition-colors">{t(item.label)}</span>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            {renderShortcutConflictBadge(item.id as keyof typeof shortcuts)}
                                                            <KeyRecorder
                                                                currentKeys={shortcuts[item.id as keyof typeof shortcuts]}
                                                                onSave={(keys) => updateShortcut(item.id as any, keys)}
                                                            />
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>

                                        {/* Window Category */}
                                        <div>
                                            <h4 className="settings-title text-text-primary mb-3">{t('Window')}</h4>
                                            <div className="space-y-1">
                                                {[
                                                    { id: 'moveWindowUp', label: 'Move Window Up', icon: <ArrowUp size={14} /> },
                                                    { id: 'moveWindowDown', label: 'Move Window Down', icon: <ArrowDown size={14} /> },
                                                    { id: 'moveWindowLeft', label: 'Move Window Left', icon: <ArrowLeft size={14} /> },
                                                    { id: 'moveWindowRight', label: 'Move Window Right', icon: <ArrowRight size={14} /> }
                                                ].map((item, i) => (
                                                    <div key={i} className="flex items-center justify-between py-1.5 group">
                                                        <div className="flex items-center gap-3">
                                                            <span className="text-text-tertiary group-hover:text-text-primary transition-colors w-5 flex justify-center">{item.icon}</span>
                                                            <span className="text-sm text-text-secondary font-medium group-hover:text-text-primary transition-colors">{t(item.label)}</span>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            {renderShortcutConflictBadge(item.id as keyof typeof shortcuts)}
                                                            <KeyRecorder
                                                                currentKeys={shortcuts[item.id as keyof typeof shortcuts]}
                                                                onSave={(keys) => updateShortcut(item.id as any, keys)}
                                                            />
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeTab === 'audio' && (
                                <div className="space-y-6 animated fadeIn" data-settings-stagger>


                                    {/* ── Audio Configuration Section ── */}
                                    <div>
                                        {/* Test Sound sits on the heading line, on the right: it checks the
                                            whole section's output path, not one card. On the page, not a
                                            card, so it takes General's button fill (bg-component, as Theme
                                            and Check use): the selects' bg-input vanishes on this background. */}
                                        <div className="flex items-start justify-between gap-4 mb-4">
                                            <div>
                                                <h3 className="settings-heading text-text-primary mb-1">{t('Audio Configuration')}</h3>
                                                <p className="text-xs text-text-secondary">{t('Manage input and output devices.')}</p>
                                            </div>
                                            <MeetingButton
                                                variant="secondary"
                                                size="sm"
                                                className="mt-0.5 shrink-0"
                                                onPress={async () => {
                                                    // The tone lasts 1s; the icon says so for as long.
                                                    setTestSoundPlaying(true);
                                                    clearTimeout(testSoundTimer.current);
                                                    testSoundTimer.current = setTimeout(() => setTestSoundPlaying(false), 1000);
                                                    try {
                                                        const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
                                                        if (!AudioContext) {
                                                            console.error("Web Audio API not supported");
                                                            return;
                                                        }

                                                        const ctx = new AudioContext();

                                                        if (ctx.state === 'suspended') {
                                                            await ctx.resume();
                                                        }

                                                        const oscillator = ctx.createOscillator();
                                                        const gainNode = ctx.createGain();

                                                        oscillator.connect(gainNode);
                                                        gainNode.connect(ctx.destination);

                                                        oscillator.type = 'sine';
                                                        oscillator.frequency.setValueAtTime(523.25, ctx.currentTime);
                                                        gainNode.gain.setValueAtTime(0.5, ctx.currentTime);
                                                        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 1.0);

                                                        if (selectedOutput && (ctx as any).setSinkId) {
                                                            try {
                                                                await (ctx as any).setSinkId(selectedOutput);
                                                            } catch (e) {
                                                                console.warn("Error setting sink for AudioContext", e);
                                                            }
                                                        }

                                                        oscillator.start();
                                                        oscillator.stop(ctx.currentTime + 1.0);
                                                    } catch (e) {
                                                        console.error("Error playing test sound", e);
                                                    }
                                                }}
                                            >
                                                <SettingsMotionReady.Provider value={true}>
                                                    <Presence kind="icon" id={testSoundPlaying ? 'playing' : 'idle'}>
                                                        {testSoundPlaying ? <Volume2 size={12} /> : <Speaker size={12} />}
                                                    </Presence>
                                                </SettingsMotionReady.Provider>
                                                {t('Test Sound')}
                                            </MeetingButton>
                                        </div>

                                        {/* Device-fallback banner: shown when main process couldn't
                                            open the selected device and silently used the default. */}
                                        {deviceFallbackNotice && (
                                            <div className="mb-4 flex items-start gap-2.5 px-3 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 settings-swap-in">
                                                <AlertCircle size={14} className="text-amber-400 shrink-0 mt-0.5" />
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-xs text-amber-200/90 leading-snug">
                                                        {deviceFallbackNotice.kind === 'input' ? t('Selected microphone') : t('Selected output device')}
                                                        {deviceFallbackNotice.requested ? ` "${deviceFallbackNotice.requested}"` : ''} {t("couldn't be opened — using")} <span className="font-medium">{deviceFallbackNotice.actual ?? t('no device')}</span> {t('instead.')}
                                                    </p>
                                                    {deviceFallbackNotice.reason && (
                                                        <p className="text-[11px] text-amber-200/60 mt-1 font-mono break-all">{deviceFallbackNotice.reason}</p>
                                                    )}
                                                </div>
                                                <MeetingButton
                                                    variant="ghost"
                                                    size="sm"
                                                    onPress={() => {
                                                        // Clear stale localStorage so the next meeting starts clean.
                                                        if (deviceFallbackNotice.kind === 'input') {
                                                            localStorage.removeItem('preferredInputDeviceId');
                                                            setSelectedInput('default');
                                                        } else {
                                                            localStorage.removeItem('preferredOutputDeviceId');
                                                            setSelectedOutput('default');
                                                        }
                                                        setDeviceFallbackNotice(null);
                                                    }}
                                                >
                                                    {t('Reset')}
                                                </MeetingButton>
                                            </div>
                                        )}

                                        <div className="space-y-4">
                                            {/* The two meters, side by side on one line, and set apart from
                                                the device cards below (pb-4). Both run off the same audio test;
                                                the system meter answers "will the app hear the person I am
                                                talking to", which the mic meter cannot. */}
                                            <div className="pb-4">
                                                <div className="grid grid-cols-2 gap-4">
                                                    <div>
                                                        <div className="flex justify-between text-xs text-text-secondary mb-2 px-1">
                                                            <span>{t('Input Level')}</span>
                                                        </div>
                                                        <div className="h-1.5 bg-bg-input rounded-full overflow-hidden">
                                                            <div
                                                                className="h-full w-full origin-left bg-green-500 transition-transform ease-out motion-reduce:transition-none"
                                                                style={{ transform: `scaleX(${Math.min(1, Math.max(0, micLevel / 100))})`, transitionDuration: micFalling ? '350ms' : '80ms' }}
                                                            />
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <div className="flex justify-between text-xs text-text-secondary mb-2 px-1">
                                                            <span>{t('System Audio Level')}</span>
                                                            {systemAudioError && (
                                                                <span className="text-red-500 settings-swap-in" title={systemAudioError}>
                                                                    {t('Unavailable')}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="h-1.5 bg-bg-input rounded-full overflow-hidden">
                                                            <div
                                                                className="h-full w-full origin-left bg-green-500 transition-transform ease-out motion-reduce:transition-none"
                                                                style={{ transform: `scaleX(${Math.min(1, Math.max(0, systemAudioLevel / 100))})`, transitionDuration: systemFalling ? '350ms' : '80ms' }}
                                                            />
                                                        </div>
                                                    </div>
                                                </div>
                                                {/* Full width under the pair: the reason is a sentence, and half
                                                    a column would wrap it into a block. */}
                                                {systemAudioError && (
                                                    <p className="text-xs text-red-500 mt-2 px-1 settings-swap-in">{systemAudioError}</p>
                                                )}
                                            </div>

                                            {/* Input and Output Device side by side: each card held one select
                                                across the whole column. */}
                                            <div className="grid grid-cols-2 gap-4">
                                                <CustomSelect
                                                    label={t("Input Device")}
                                                    value={selectedInput}
                                                    options={inputDevices}
                                                    onChange={(id) => {
                                                        setSelectedInput(id);
                                                        localStorage.setItem('preferredInputDeviceId', id);
                                                    }}
                                                    placeholder={t("Default Microphone")}
                                                />

                                                <CustomSelect
                                                    label={t("Output Device")}
                                                    value={selectedOutput}
                                                    options={outputDevices}
                                                    onChange={(id) => {
                                                        setSelectedOutput(id);
                                                        localStorage.setItem('preferredOutputDeviceId', id);
                                                    }}
                                                    placeholder={t("Default Speakers")}
                                                />
                                            </div>

                                        </div>
                                    </div>
                                </div>
                            )}









                            </ErrorBoundary>
                        </Modal.Body>
                            </Tabs.Panel>
                        </Tabs>
                    </div>
                        </Modal.Dialog>
                    </Modal.Container>
                </Modal.Backdrop>
            </Modal>


            {/* ------------------------------------------------------------------ */}
            {/* Live Preview — mockup sits below the z-50 modal                    */}
            {/* ------------------------------------------------------------------ */}
            {/* ------------------------------------------------------------------ */}
            {/* Live Preview — mockup sits below the z-50 modal                    */}
            {/* ALWAYS MOUNTED to prevent React AnimatePresence lag spikes         */}
            {/* ------------------------------------------------------------------ */}
        </>
    );
};

export default SettingsOverlay;
