import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useT } from '../../i18n';
import { RefreshCw, Plus, ArrowUpRight, FileText, Trash2 } from 'lucide-react';


import { useToggleInit } from '../../components/settings/useToggleInit';
import { plainMeetingTitle } from '../../lib/codingAnswer.mjs';
import MeetingDetails from '../history/MeetingDetails';
import TopSearchPill from './TopSearchPill';
import GlobalChatOverlay from '../chat/GlobalChatOverlay';
import { motion, AnimatePresence, useReducedMotion, type TargetAndTransition, type Variants } from 'framer-motion';
import { Card, EmptyState, MeetingButton, PrivacySwitch } from '@meetingus/ui';
import { analytics } from '../../lib/analytics/analytics.service'; // Added analytics import
import { useShortcuts } from '../../hooks/useShortcuts';
import { useResolvedTheme } from '../../hooks/useResolvedTheme';
import { isMac } from '../../utils/platformUtils';
import WindowControls from './WindowControls';

interface Meeting {
    id: string;
    title: string;
    date: string;
    duration: string;
    summary: string;
    detailedSummary?: {
        actionItems: string[];
        keyPoints: string[];
    };
    transcript?: Array<{
        speaker: string;
        text: string;
        timestamp: number;
    }>;
    usage?: Array<{
        type: 'assist' | 'followup' | 'chat' | 'followup_questions';
        timestamp: number;
        question?: string;
        answer?: string;
        items?: string[];
    }>;
    active?: boolean; // UI state
    time?: string; // Optional for compatibility
}

/**
 * Something outside the Launcher asking it to open its search bar or a meeting
 * (Settings › About). A new `seq` is a new request, so asking twice works.
 */
export type LauncherRequest =
    | { kind: 'search'; seq: number }
    // The first-run guide's step 8 (Start Meetingus again): back to Home.
    | { kind: 'home'; seq: number }
    | { kind: 'meeting'; id: string; seq: number }
    ;

interface LauncherProps {
    request?: LauncherRequest | null;
    onStartMeeting: () => void;
    onOpenSettings: (tab?: string) => void;
}

// Helper to format date groups
const getGroupLabel = (dateStr: string) => {
    if (dateStr === "Today") return "Today"; // Backward compatibility

    const date = new Date(dateStr);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const checkDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());

    if (checkDate.getTime() === today.getTime()) return "Today";
    if (checkDate.getTime() === yesterday.getTime()) return "Yesterday";

    return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};

// Helper to format time (e.g. 3:14pm)
const formatTime = (dateStr: string) => {
    if (dateStr === "Today") return "Just now"; // Legacy
    const date = new Date(dateStr);
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();
};

const Launcher: React.FC<LauncherProps> = ({ request, onStartMeeting, onOpenSettings }) => {
    const t = useT();
    const [meetings, setMeetings] = useState<Meeting[]>([]);
    const [isDetectable, setIsDetectable] = useState(false);
    const [isMeetingActive, setIsMeetingActive] = useState(false);
    const [selectedMeeting, setSelectedMeeting] = useState<Meeting | null>(null);
    // The notes page's "ask about this meeting" chat is open. See the details
    // panel's z-index below.
    const [meetingChatOpen, setMeetingChatOpen] = useState(false);
    // Corner notices for screen sharing and mirroring.
    const [notification, setNotification] = useState<'shown-after-mirror' | 'shown-while-mirrored' | 'shown-after-share' | 'shown-while-sharing' | null>(null);
    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | null = null;
        const off = window.electronAPI?.onMirrorNotice?.((kind) => {
            setNotification(kind);
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => setNotification((n) => (n === kind ? null : n)), 8000);
        });
        return () => { off?.(); if (timer) clearTimeout(timer); };
    }, []);

    // Global search state (for AI chat overlay)
    const [isGlobalChatOpen, setIsGlobalChatOpen] = useState(false);
    const [submittedGlobalQuery, setSubmittedGlobalQuery] = useState('');

    const fetchMeetings = () => {
        if (window.electronAPI && window.electronAPI.getRecentMeetings) {
            window.electronAPI.getRecentMeetings()
                .then((list: Meeting[]) => setMeetings(list.filter((meeting) => meeting.id !== 'demo-meeting')))
                .catch(err => console.error("Failed to fetch meetings:", err));
        }
    };

    const { isShortcutPressed, shortcuts } = useShortcuts();
    const isLight = useResolvedTheme() === 'light';

    useEffect(() => {
        let mounted = true;
        console.log("Launcher mounted");

        // Sync initial undetectable state
        if (window.electronAPI?.getUndetectable) {
            window.electronAPI.getUndetectable().then((undetectable) => {
                if (mounted) {
                    setIsDetectable(!undetectable);
                    analytics.setUndetectable(undetectable);
                }
            });
        }

        // Listen for undetectable changes
        let removeUndetectableListener: (() => void) | undefined;
        if (window.electronAPI?.onUndetectableChanged) {
            removeUndetectableListener = window.electronAPI.onUndetectableChanged((undetectable) => {
                if (mounted) {
                    setIsDetectable(!undetectable);
                    analytics.setUndetectable(undetectable);
                }
            });
        }

        fetchMeetings();

        // Sync initial meeting active state — guarded so unmounted component isn't written to
        if (window.electronAPI?.getMeetingActive) {
            window.electronAPI.getMeetingActive()
                .then((active) => { if (mounted) setIsMeetingActive(active); })
                .catch(() => {});
        }

        // Listen for meeting state changes (e.g. meeting started/ended from overlay)
        let removeMeetingStateListener: (() => void) | undefined;
        if (window.electronAPI?.onMeetingStateChanged) {
            removeMeetingStateListener = window.electronAPI.onMeetingStateChanged(({ isActive }) => {
                setIsMeetingActive(isActive);
            });
        }

        // Listen for background updates (e.g. after meeting processing finishes)
        const removeMeetingsListener = window.electronAPI.onMeetingsUpdated(() => {
            console.log("Received meetings-updated event");
            fetchMeetings();
        });

        return () => {
            mounted = false;
            if (removeMeetingsListener) removeMeetingsListener();
            if (removeUndetectableListener) removeUndetectableListener();
            if (removeMeetingStateListener) removeMeetingStateListener();
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []); // Mount-only: stable setup that must run exactly once

    // Separate effect for keyboard listener — re-registers when isShortcutPressed changes
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (isShortcutPressed(e, 'toggleVisibility')) {
                e.preventDefault();
                window.electronAPI.toggleWindow();
            } else if (isShortcutPressed(e, 'moveWindowUp')) {
                e.preventDefault();
                window.electronAPI.moveWindowUp?.();
            } else if (isShortcutPressed(e, 'moveWindowDown')) {
                e.preventDefault();
                window.electronAPI.moveWindowDown?.();
            } else if (isShortcutPressed(e, 'moveWindowLeft')) {
                e.preventDefault();
                window.electronAPI.moveWindowLeft?.();
            } else if (isShortcutPressed(e, 'moveWindowRight')) {
                e.preventDefault();
                window.electronAPI.moveWindowRight?.();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isShortcutPressed]);

    // Declared above the `!window.electronAPI` early return below — a hook after
    // that guard would break the rules of hooks on the error path.
    const detectableToggleInit = useToggleInit();

    const toggleDetectable = () => {
        const newState = !isDetectable;
        setIsDetectable(newState);
        window.electronAPI?.setUndetectable(!newState); // Note: setUndetectable takes the *undetectable* state, which is inverse of *detectable*
        analytics.trackModeSelected(newState ? 'launcher' : 'undetectable'); // If visible (detectable), mode is normal/launcher. If not detectable, mode is undetectable.
    };

    // Group meetings
    const groupedMeetings = meetings.reduce((acc, meeting) => {
        const label = getGroupLabel(meeting.date);
        if (!acc[label]) acc[label] = [];
        acc[label].push(meeting);
        return acc;
    }, {} as Record<string, Meeting[]>);

    // Group order (Today, Yesterday, then others sorted new to old is implicit via API return order ideally, 
    // but JS object key order isn't guaranteed. We can use a Map or just known keys.)
    // Simple sort for keys:
    const sortedGroups = Object.keys(groupedMeetings).sort((a, b) => {
        if (a === 'Today') return -1;
        if (b === 'Today') return 1;
        if (a === 'Yesterday') return -1;
        if (b === 'Yesterday') return 1;
        // Approximation for others: parse date
        return new Date(b).getTime() - new Date(a).getTime();
    });


    // A transcript moment to open the selected meeting at (a "Search past
    // meetings" hit). Cleared by any other navigation so a later open starts on
    // the summary as usual.
    const [selectedMomentMs, setSelectedMomentMs] = useState<number | null>(null);

    const handleOpenMeeting = async (meeting: Meeting) => {
        setSelectedMomentMs(null);
        console.log("[Launcher] Opening meeting:", meeting.id);
        analytics.trackCommandExecuted('open_meeting_details');

        // Fetch full meeting details including transcript and usage
        if (window.electronAPI && window.electronAPI.getMeetingDetails) {
            try {
                console.log("[Launcher] Fetching full meeting details...");
                const fullMeeting = await window.electronAPI.getMeetingDetails(meeting.id);
                console.log("[Launcher] Got meeting details:", fullMeeting);
                console.log("[Launcher] Transcript count:", fullMeeting?.transcript?.length);
                console.log("[Launcher] Usage count:", fullMeeting?.usage?.length);
                if (fullMeeting) {
                    setSelectedMeeting(fullMeeting);
                    return;
                }
            } catch (err) {
                console.error("[Launcher] Failed to fetch meeting details:", err);
            }
        } else {
            console.warn("[Launcher] getMeetingDetails not available on electronAPI");
        }
        // Fallback to list-view data if fetch fails
        setSelectedMeeting(meeting);
    };

    // The global chat sits over the notes and closes on the same Esc press.
    // Stable identity: MeetingDetails re-subscribes its Esc listener whenever
    // onBack changes, which was every Launcher render.
    const handleBack = useCallback(() => {
        if (isGlobalChatOpen) return;
        setSelectedMeeting(null);
        setSelectedMomentMs(null);
    }, [isGlobalChatOpen]);
    // Open a search hit BY ID at the moment it was said. The hit may be older than
    // the 50 meetings this list holds, so it is fetched directly rather than looked
    // up in `meetings`. Returns false when it cannot be opened (caller falls back).
    const openMeetingAtMoment = async (meetingId: string, momentMs?: number): Promise<boolean> => {
        try {
            const full = await window.electronAPI?.getMeetingDetails?.(meetingId);
            if (!full) return false;
            setSelectedMomentMs(typeof momentMs === 'number' ? momentMs : null);
            setSelectedMeeting(full);
            return true;
        } catch {
            return false;
        }
    };

    // Requests from outside (Settings › About). A meeting is fetched by id, as a
    // search hit is; one that no longer exists (the demo meeting deleted, say)
    // leaves the Launcher where it is.
    const [searchOpenRequest, setSearchOpenRequest] = useState(0);
    const handledRequest = useRef(request?.seq ?? 0);
    useEffect(() => {
        if (!request || request.seq === handledRequest.current) return;
        handledRequest.current = request.seq;
        if (request.kind === 'search') setSearchOpenRequest(request.seq);
        else if (request.kind === 'home') {
            setSelectedMeeting(null);
            setSelectedMomentMs(null);
            setIsGlobalChatOpen(false);
        }
        else void openMeetingAtMoment(request.id);
        // openMeetingAtMoment only reads setters and the IPC bridge.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [request]);

    // Helper to format duration to mm:ss or mmm:ss
    // Helper to format duration to mm:ss or mmm:ss
    const formatDurationPill = (durationStr: string) => {
        if (!durationStr) return "00:00";

        // Check if it's already in colon format (e.g. "5:30", "105:20")
        if (durationStr.includes(':')) {
            const parts = durationStr.split(':');
            const mins = parts[0];
            const secs = parts[1] || "00";

            // Allow 3 digits for mins if >= 100, otherwise pad to 2
            const formattedMins = mins.length >= 3 ? mins : mins.padStart(2, '0');
            return `${formattedMins}:${secs}`;
        }

        // Fallback for "X min" format (legacy)
        const minutes = parseInt(durationStr.replace('min', '').trim()) || 0;
        const mm = minutes.toString().padStart(2, '0');
        return `${mm}:00`;
    };

    // ── List ⇄ meeting-notes navigation transition ─────────────────────────────
    // Cover/uncover model: the details panel is ALWAYS the upper layer (z-20) and
    // the list is ALWAYS the lower layer (z-10). The list never moves laterally,
    // it only recedes by scaling *up* past the clip box. Scaling up (rather than
    // the usual iOS scale down) is deliberate: the container clips the overflow,
    // so no edge of the window is ever uncovered mid-transition — important
    // because this is a transparent Electron surface where an uncovered edge is a
    // hole to the desktop, not a background colour.
    //
    // Because direction is decided by *which layer mounts*, not by which meeting
    // is selected, handleOpenMeeting / handleBack both produce the
    // correct motion with no direction state to keep in sync.
    //
    // The details layer is split in two, and that split is the whole reason this
    // reads as smooth. Fading one combined panel from opacity 0 meant the list
    // stayed legible *through* the notes for the length of the fade — you read
    // two documents stacked on each other, gradient promo card and all. Instead:
    //
    //   1. a veil painted in the meeting-notes grey covers the list first, fast.
    //      A flat colour fading over content reads as a surface arriving; it has
    //      no text of its own to ghost against.
    //   2. the notes content settles onto that already-opaque surface. Because
    //      MeetingDetails' own root is painted the SAME grey, fading the content
    //      only ever fades the *text* — the background never flickers, and the
    //      20px the content travels only ever uncovers more of the same colour.
    const prefersReducedMotion = useReducedMotion();
    // iOS/Ionic panel curve — strong ease-out, no overshoot. Used for the parts
    // that are mechanical rather than expressive: the veil landing and lifting.
    const NAV_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

    // Apple states its springs as duration + bounce rather than stiffness and
    // damping, and this is the reason the motion reads as an object settling
    // rather than a value being tweened: a spring decelerates asymmetrically and
    // keeps a trace of momentum right at the end, where a bezier simply stops.
    // Bounce stays near zero — a full-window surface that overshoots reads as
    // sloppy, not playful. What is wanted is the settle, not the wobble.
    const SETTLE = { type: 'spring' as const, duration: 0.62, bounce: 0.05 };
    // Leaving is the system getting out of the way, so it is quicker and has no
    // bounce at all.
    const RELEASE = { type: 'spring' as const, duration: 0.46, bounce: 0 };

    // Exactly the token MeetingDetails paints its own root with. If these two
    // ever disagree the seam becomes visible as a tint shift mid-transition.
    const NOTES_SURFACE = isLight ? 'bg-bg-secondary' : 'bg-bg-elevated';

    // Nothing visual — this only carries the variant labels down to the two
    // layers below and takes the panel out of the hit-testing path on the way out.
    const panelVariants: Variants = {
        hidden: {},
        shown: {},
        gone: { pointerEvents: 'none' },
    };

    // The grey. Deliberately NOT slowed along with everything else: it is the
    // mechanical half of the transition, and it is also the thing standing
    // between the notes and the list. It reaches full opacity around 160ms, and
    // every frame after that the list is completely hidden — so time spent
    // beyond this point would be spent on something nobody can see, while time
    // added *before* it would put the list back underneath the notes text.
    const veilVariants: Variants = prefersReducedMotion
        ? {
            hidden: { opacity: 0 },
            shown: { opacity: 1, transition: { duration: 0.16, ease: 'linear' } },
            gone: { opacity: 0, transition: { duration: 0.16, ease: 'linear' } },
        }
        : {
            hidden: { opacity: 0 },
            shown: { opacity: 1, transition: { duration: 0.16, ease: 'easeOut' } },
            // Lingers well past the text, then lifts. Leaving in the other order
            // would flash the list behind still-legible notes.
            gone: { opacity: 0, transition: { duration: 0.3, ease: NAV_EASE, delay: 0.18 } },
        };

    // The notes. This is where the length lives — the part worth watching.
    //
    // The delay is tuned to one invariant, verified frame by frame: content must
    // never be legible while the list still is. Whenever content opacity is above
    // ~0.05, veil opacity is already above ~0.97.
    //
    // The scale is what separates this from a slide. Coming forward from 0.985
    // while travelling the last 28px reads as the page arriving in depth rather
    // than sliding along a rail; at full size the difference is a couple of
    // pixels of text, which is exactly the amount you feel without seeing.
    const contentVariants: Variants = prefersReducedMotion
        ? {
            hidden: { opacity: 0 },
            shown: { opacity: 1, transition: { duration: 0.16, ease: 'linear', delay: 0.06 } },
            gone: { opacity: 0, transition: { duration: 0.14, ease: 'linear' } },
        }
        : {
            hidden: { opacity: 0, transform: 'translateX(28px) scale(0.985)' },
            shown: {
                opacity: 1,
                transform: 'translateX(0px) scale(1)',
                transition: {
                    opacity: { duration: 0.34, ease: 'easeOut', delay: 0.15 },
                    transform: SETTLE,
                },
            },
            gone: {
                opacity: 0,
                transform: 'translateX(22px) scale(0.99)',
                transition: {
                    opacity: { duration: 0.18, ease: 'easeOut' },
                    transform: RELEASE,
                },
            },
        };

    // The list keeps opacity 1 throughout — it is covered by an opaque surface,
    // so cross-dissolving it too would only muddy the blend. It recedes a little
    // further than before (4.5%) and on the same spring as the notes, so coming
    // back the two halves settle as one movement rather than two.
    //
    // Under reduced motion it still needs *something* to animate even though it
    // must not move: AnimatePresence drops an exiting child as soon as its exit
    // animation finishes, and an empty target finishes on the first frame —
    // measured, the list unmounted at 3ms and the veil then faded in over bare
    // background. The 0.999 is imperceptible and holds the layer for the fade.
    const listRecede: TargetAndTransition = prefersReducedMotion
        ? { opacity: 0.999, transition: { duration: 0.16, ease: 'linear' } }
        : { transform: 'scale(1.045)', transition: RELEASE };
    const listSettle: TargetAndTransition = prefersReducedMotion
        ? { opacity: 1, transition: { duration: 0.16, ease: 'linear' } }
        : { transform: 'scale(1)', transition: SETTLE };

    // After every hook: an early return above them would change the hook count between renders.
    if (!window.electronAPI) {
        return <div className="text-white p-10">Error: Electron API not initialized. Check preload script.</div>;
    }

    return (
        <div className="meetingus-launcher h-full w-full flex flex-col bg-bg-primary text-text-primary font-sans overflow-hidden selection:bg-accent-secondary/30">
            {/* 1. Header (Static) */}
            <header className="meetingus-topbar relative w-full shrink-0 drag-region select-none z-[200]">
                <span className="meetingus-titlebar-name">meetingus</span>

                {/* Center: Spotlight-style Search Pill */}
                <TopSearchPill
                    meetings={meetings}
                    openRequest={searchOpenRequest}
                    onAIQuery={(query) => {
                        analytics.trackCommandExecuted('ai_query_search');
                        setSubmittedGlobalQuery(query);
                        setIsGlobalChatOpen(true);
                    }}
                    onLiteralSearch={(query) => {
                        analytics.trackCommandExecuted('literal_search');
                        // GLOBAL SEARCH V2 (Phase 9): real local-DB literal search behind
                        // global_search_v2_enabled. When enabled and there's a match, open
                        // the top-ranked meeting directly. Otherwise fall back to the
                        // existing AI-query behavior (preserved). The backend returns
                        // { enabled:false } when the flag is off, so this is a pure no-op then.
                        // The handler stays synchronous (prop is `(q) => void`); the await
                        // runs in an inner IIFE so we never return a floating Promise to the
                        // event-handler prop.
                        const runFallback = () => {
                            setSubmittedGlobalQuery(query);
                            setIsGlobalChatOpen(true);
                        };
                        void (async () => {
                            try {
                                const resp = await window.electronAPI.searchGlobalMeetings?.(query);
                                if (resp?.enabled && Array.isArray(resp.results)) {
                                    // Best hit that is a real meeting (long-term-memory hits
                                    // carry a synthetic id), opened at the matching line.
                                    const top = resp.results.find((r: any) => typeof r?.meetingId === 'string' && !r.meetingId.startsWith('hindsight:'));
                                    if (top && await openMeetingAtMoment(top.meetingId, top.timestampMs)) {
                                        analytics.trackCommandExecuted('open_meeting_from_search');
                                        return;
                                    }
                                }
                            } catch (_) { /* fall through to AI query */ }
                            runFallback();
                        })();
                    }}
                    onOpenMeeting={(meetingId) => {
                        const meeting = meetings.find(m => m.id === meetingId);
                        if (meeting) {
                            handleOpenMeeting(meeting);
                            analytics.trackCommandExecuted('open_meeting_from_search');
                            return;
                        }
                        // A long-term memory can link to a meeting older than the 50
                        // this list holds — open that one by id.
                        void openMeetingAtMoment(meetingId).then((opened) => {
                            if (opened) analytics.trackCommandExecuted('open_meeting_from_search');
                        });
                    }}
                />

                {/* Right: Actions */}
                {/* ml-auto: sole in-flow child now that the nav arrows are gone (the pill is absolute). */}
                <div className={`meetingus-topbar-actions ml-auto flex items-center no-drag shrink-0 ${isMac ? 'mr-1' : ''}`}>
                    <MeetingButton variant="icon" tooltip={t("Settings")} onPress={() => onOpenSettings()}>
                        <svg width={18} height={18} viewBox="1.2 1.2 21.6 21.6" fill="none" aria-hidden="true">
                            <path fillRule="evenodd" d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0Z" fill="currentColor" opacity="0.9"/>
                        </svg>
                    </MeetingButton>
                    {!isMac && <WindowControls />}
                </div>
            </header>

            <div className="relative flex-1 flex flex-col overflow-hidden">
                {!isDetectable && (
                    <div className={`absolute inset-1 border-2 border-dashed rounded-2xl pointer-events-none z-[100] ${isLight ? 'border-black/15' : 'border-white/20'}`} />
                )}
                {/* initial={false} — the panel that is present on first paint must not
                    animate in: the launcher is opened by a global shortcut many times a
                    day, and an entrance animation there only makes it feel slower. */}
                <AnimatePresence initial={false}>
                    {selectedMeeting ? (
                        <motion.div
                            key="details"
                            data-page="details"
                            // z-20 is the cover/uncover order (above the list at
                            // z-10). While the meeting chat is open the page goes
                            // above the header (z-[200]) and the undetectable ring
                            // (z-[100]) too: the chat's dim lives in this page, and
                            // like the dim behind Settings and the toasters it has to
                            // cover the whole window, header included.
                            className={`absolute inset-0 overflow-hidden ${meetingChatOpen ? 'z-[250]' : 'z-20'}`}
                            variants={panelVariants}
                            initial="hidden"
                            animate="shown"
                            exit="gone"
                        >
                            {/* The grey, covering the list before any notes text
                                is legible. Purely a surface — it holds no content,
                                so there is nothing for the list to ghost against
                                while it fades. */}
                            <motion.div
                                data-layer="veil"
                                className={`absolute inset-0 ${NOTES_SURFACE}`}
                                variants={veilVariants}
                            />
                            {/* Settles onto the surface above. MeetingDetails paints
                                its own root the same grey, so the 20px of travel
                                only ever uncovers more of that same colour. */}
                            {/* While the meeting chat is open the settled
                                transform is forced off (!transform-none beats
                                Framer's inline style). translateX(0) scale(1) is
                                invisible but still a transform, and a transformed
                                ancestor is the containing block for every
                                position:fixed inside it — it cut the chat's
                                full-window dim to this layer, short of the header.
                                Not via transitionEnd: Framer then animates the exit
                                FROM 'none' as if from scale(0), and the page
                                collapsed to 20% on the way back (measured). Only
                                while the chat is open, so the exit always starts
                                from Framer's own identity transform. */}
                            <motion.div
                                data-layer="content"
                                className={`relative h-full w-full ${meetingChatOpen ? '!transform-none' : ''}`}
                                variants={contentVariants}
                            >
                                {/* Keyed by meeting: the page copies its meeting into state once, so
                                    opening another meeting over an open page (the notes window's
                                    "Open meeting", a search hit) kept the old page and its Ask. */}
                                <MeetingDetails
                                    key={selectedMeeting.id}
                                    meeting={selectedMeeting}
                                    initialMomentMs={selectedMomentMs ?? undefined}
                                    onBack={handleBack}
                                    onOpenSettings={onOpenSettings}
                                    onChatOpenChange={setMeetingChatOpen}
                                    onTitleSaved={fetchMeetings}
                                />
                            </motion.div>
                        </motion.div>
                    ) : (
                        <motion.div
                            key="launcher"
                            data-page="launcher"
                            className="absolute inset-0 z-10 flex flex-col overflow-hidden"
                            initial={listRecede}
                            animate={listSettle}
                            exit={listRecede}
                        >

                            <main className="meetingus-launcher-library flex-1 overflow-y-auto custom-scrollbar">
                                <div className="meetingus-launcher-shell mx-auto">
                                    <div className="meetingus-launcher-heading">
                                        <div className="meetingus-brand-cluster">
                                            <h1>{t('Recent meetings')}</h1>
                                            <div className="meetingus-session-controls">
                                                <PrivacySwitch
                                                    checked={!isDetectable}
                                                    label={isDetectable ? t('Detectable') : t('Undetectable')}
                                                    onChange={() => { detectableToggleInit.arm(); toggleDetectable(); }}
                                                />
                                            </div>
                                        </div>

                                        <MeetingButton
                                            className="meetingus-session-action"
                                            variant="primary"
                                            onPress={() => {
                                                if (isMeetingActive) {
                                                    window.electronAPI?.setWindowMode?.('overlay', true);
                                                    analytics.trackCommandExecuted('resume_meeting_from_launcher');
                                                } else {
                                                    onStartMeeting();
                                                    analytics.trackCommandExecuted('start_meetingus_cta');
                                                }
                                            }}
                                        >
                                            {isMeetingActive ? <ArrowUpRight size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
                                            {t(isMeetingActive ? 'Meeting ongoing' : 'Start meeting')}
                                        </MeetingButton>
                                    </div>

                                </div>
                                    <div className="meetingus-library-inner mx-auto">
                                        {sortedGroups.map((label) => (
                                            <section key={label} className="meetingus-library-group">
                                                <h2>{label}</h2>
                                                <div className="meetingus-library-list">
                                                    <AnimatePresence initial={false}>
                                                    {groupedMeetings[label].map((m) => (
                                                        <motion.div
                                                            key={m.id}
                                                            layoutId={`meeting-${m.id}`}
                                                            exit={prefersReducedMotion
                                                                ? { opacity: 0, pointerEvents: 'none', transition: { duration: 0.15 } }
                                                                : { opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0, marginTop: 0, pointerEvents: 'none', transition: { duration: 0.25, ease: [0.22, 1, 0.36, 1] } }}
                                                            className="group meetingus-meeting-row relative"
                                                            data-processing={m.title === 'Processing...' || undefined}
                                                        >
                                                            <MeetingButton
                                                                variant="ghost"
                                                                className="meetingus-meeting-open"
                                                                ariaLabel={`${t('Open meeting')}: ${plainMeetingTitle(m.title)}`}
                                                                onPress={() => handleOpenMeeting(m)}
                                                            >
                                                            <span className="meetingus-row-mark" aria-hidden="true">
                                                                <FileText size={17} />
                                                            </span>
                                                            <span className="meetingus-row-title">
                                                                {plainMeetingTitle(m.title)}
                                                            </span>

                                                            <span className="meetingus-row-meta">
                                                                {m.title === 'Processing...' ? (
                                                                    <span className="flex items-center gap-2">
                                                                        <RefreshCw size={12} className="motion-safe:animate-spin text-accent-primary" />
                                                                        <span className="text-xs text-accent-primary font-medium">{t('Finalizing...')}</span>
                                                                    </span>
                                                                ) : (
                                                                    <>
                                                                        <span className="meetingus-row-duration">{formatDurationPill(m.duration)}</span>
                                                                        <span className="meetingus-row-time">{formatTime(m.date)}</span>
                                                                    </>
                                                                )}
                                                            </span>
                                                            </MeetingButton>

                                                            <div className="meetingus-row-actions">
                                                                <MeetingButton
                                                                    variant="icon"
                                                                    size="sm"
                                                                    tooltip={t('Delete')}
                                                                    ariaLabel={`${t('Delete')} ${plainMeetingTitle(m.title)}`}
                                                                    onPress={() => {
                                                                        void (async () => {
                                                                            if (window.electronAPI?.deleteMeeting) {
                                                                                const success = await window.electronAPI.deleteMeeting(m.id);
                                                                                if (success) setMeetings(prev => prev.filter(meeting => meeting.id !== m.id));
                                                                            }
                                                                        })();
                                                                    }}
                                                                >
                                                                    <Trash2 size={16} />
                                                                </MeetingButton>
                                                            </div>
                                                        </motion.div>
                                                    ))}
                                                    </AnimatePresence>
                                                </div>
                                            </section>
                                        ))}

                                        {meetings.length === 0 && (
                                            <EmptyState className="meetingus-empty-state">
                                                <FileText aria-hidden="true" size={24} />
                                                <strong>{t('No recent meetings.')}</strong>
                                            </EmptyState>
                                        )}

                                    </div>
                            </main>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>



            {/* Notification Toast - Liquid Glass (macOS 26 Tahoe Concept) */}
            <AnimatePresence>
                {notification && (
                    <motion.div
                        key={notification}
                        role="status"
                        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 16 }}
                        animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
                        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 16 }}
                        transition={{ duration: prefersReducedMotion ? 0.12 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="fixed bottom-6 right-6 z-[2000]"
                    >
                        <Card className="meetingus-refresh-toast">
                            {notification === 'shown-while-sharing' ? t('Screen shared')
                                : notification === 'shown-after-share' ? t('Sharing ended')
                                : notification === 'shown-while-mirrored' ? t('Screen mirrored')
                                : t('Mirroring ended')}
                        </Card>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Global Chat Overlay */}
            <GlobalChatOverlay
                isOpen={isGlobalChatOpen}
                onClose={() => {
                    setIsGlobalChatOpen(false);
                    setSubmittedGlobalQuery('');
                }}
                initialQuery={submittedGlobalQuery}
            />

        </div >
    );
};

export default Launcher;
