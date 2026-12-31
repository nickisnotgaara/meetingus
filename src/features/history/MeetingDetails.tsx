import React, { useState, useRef, useEffect, useLayoutEffect, useMemo } from 'react';
import { useT } from '../../i18n';
import { useResolvedTheme } from '../../hooks/useResolvedTheme';
import { ArrowLeft, Play, Check, RefreshCw, Info, History, Pencil, X, FileText } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { genMessageId } from '../../utils/messageId';

import { registerPrismLanguages } from '../../utils/registerPrismLanguages';

import { EmptyState, MeetingButton, MeetingInput, Tabs } from '@meetingus/ui';

import EditableTextBlock from '../../components/EditableTextBlock';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';



import { splitIntoWordRuns } from '../../lib/textRevealAnimation.mjs';

import { plainEmailText, plainMeetingTitle } from '../../lib/codingAnswer.mjs';




// Transcript turns, and which source-quality notes the page does not show. Kept pure so they are tested on their own.
import { groupTranscriptTurns, isHiddenQualityNote } from '../../lib/meetingNotesView.mjs';
import { type CalendarEventSnapshot } from '../../components/meeting/CalendarLinkChip';
// Your notes, earlier versions, Source and rating (2026-10-15).
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';





import { fallbackNoteSections } from '../../components/notes/notepadView';



import { type CompareReveal } from '../../components/meeting/NotesCompare';
import { readableNotesMarkdown } from '../../components/notes/notesEditorModel';

import { notesWereEdited, type VersionKey } from '../../components/meeting/notesView';

import { resumeSpot } from '../../../electron/services/meeting/meetingResume';
import { resumeSavedMeeting } from '../../lib/startMeetingRequest';
import { joinSpeakers, mergeOffers, renameSpeaker, speakerChips, type SpeakerChip } from '../../lib/speakerMerge';
import { MarkdownImage } from '../../components/MarkdownImage';

registerPrismLanguages();

const formatTime = (ms: number) => {
    const date = new Date(ms);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }).toLowerCase();
};

const formatDuration = (ms: number) => {
    const minutes = Math.floor(ms / 60000);
    const seconds = ((ms % 60000) / 1000).toFixed(0);
    return `${minutes}:${Number(seconds) < 10 ? '0' : ''}${seconds}`;
};


// ── Coding template renderer ──────────────────────────────────────────────────

interface CodingSection {
    title: string;
    body: string;
}

type DetailKind = 'approach' | 'dry-run' | 'complexity' | 'followup';

// Ordered labels for the detail pill strip. Complexity is not here: it is the cost
// chip under the code. "Approach" only appears when the full
// reasoning is longer than the one-line thesis we already show above the code.

// iOS drawer easing (Vaul/Ionic) for the panel height reveal; content crossfade
// uses a snappier out-curve.

// Mount cascade: blocks settle in with a short blur-bridged stagger.

// This section is HISTORY — read-mostly, viewed repeatedly. Animation earns its
// place only the FIRST time a given Q&A is seen this session; on every later view
// it renders instantly. This module-scope set persists across tab unmount/remount
// within the session, which is exactly the lifetime we want.

// Render a complexity string with real superscripts: "O(N^2 2^N)" → O(N²2ᴺ) via
// <sup>, plus the middot separator styled down. The exponent after ^ is the run
// of alphanumerics that follows (e.g. 2, N, log).

// Pull out the fenced code from the "Code" section, but ONLY take the single-hero
// fast-path (custom header + technique chip) when the body is EXACTLY one fenced
// block and nothing else. Anything richer (multiple blocks, or code interleaved
// with prose) returns null so the caller falls back to the full markdown renderer
// and nothing is dropped.

// Copy-to-clipboard control for the code hero. Ghosted until hover on desktop,
// icon crossfades copy → check on success and reverts after 2s.

// Title of the synthetic section holding the answer-to-say-out-loud that follows the
// last template section (see splitTrailingAnswer).


/**
 * Split a coding answer into named sections. Returns null when the answer does
 * not contain recognisable coding template headings.
 */

// GFM table renderers, defined once and shared by every ReactMarkdown surface in
// this file. Tailwind's preflight zeroes cell padding, so columns need explicit
// gaps (right padding) and a hairline under the header. The min-w-0 wrapper is
// what makes a wide table scroll instead of stretching the column it sits in,
// and `code-scroll` keeps that scrollbar discreet — see the .code-scroll block
// in index.css for why the global scrollbar rule does not cover this case.
// `tableClass` is the only thing that varies between surfaces (font size).
const makeTableComponents = (tableClass: string) => ({
    table: ({ node, ...props }: any) => (
        <div className="code-scroll w-full min-w-0 overflow-x-auto mb-2 last:mb-0">
            <table className={`border-collapse ${tableClass}`} {...props} />
        </div>
    ),
    th: ({ node, ...props }: any) => <th className="text-left align-top font-semibold text-text-primary pr-5 last:pr-0 pb-1.5 border-b border-border-muted" {...props} />,
    td: ({ node, ...props }: any) => <td className="text-left align-top text-text-secondary tabular-nums pr-5 last:pr-0 py-1" {...props} />,
});

// Shared markdown renderer config — used by both CodingAnswerBlock and plain answers.

// The thesis line inside CodingAnswerBlock: the wrapping <p> already styles it, so
// the markdown paragraph collapses to a fragment; bold reads brighter than the
// surrounding text-primary body the way it does everywhere else.
// The user's notes have no other overrides; only remote images are refused.
const NOTES_MD_COMPONENTS = { img: MarkdownImage };


// Markdown for a Usage answer: the shared components plus KaTeX ($$…$$, $…$, and
// \(…\) converted to $…$), and "**Label:**" lines kept on their own lines.
// Same math pipeline as the overlay (MeetingusInterface).

// What the Usage tab shows and copies for a stored answer: no leaked <think> block,
// the trailing [[GIST]] split off (it becomes a chip elsewhere), and no [[GIST]] lines
// left in the middle of a multi-part answer.
// A saved answer's Mermaid blocks are drawn again from their stored source
// (nothing but the answer text is persisted), by the same card the live overlay
// uses. Each block is cut out before the clean-up above runs, so the diagram
// source is never rewritten by math or bold-spacing normalisation. A replay
// never starts a repair on its own.

// Bespoke code hero: custom header (language label · technique chip · copy button),
// inner top-edge highlight instead of a drop shadow, line numbers only past 8 lines.
// FIXED WIDTH: the card is always w-full and never grows with content — a long
// unbreakable code line scrolls INSIDE the min-w-0 scroll container rather than
// stretching the card (a flex/grid child's default min-width:auto would otherwise
// let the <pre> push the whole answer column wider).

/**
 * Apple-quality coding answer renderer.
 * - Leads with a one-line thesis (first sentence of the approach), then the code.
 * - Technique rides as a chip inside the code header; complexity as an always-visible
 *   chip beneath it — the fact people came for is never behind a click.
 * - Deep reasoning (full approach / dry run / follow-up) collapses into one pill row
 *   with a sliding highlight and a single continuous-height panel (blur-bridged
 *   crossfade when switching, iOS drawer curve for open/close).
 */

// The timestamp row under a question bubble and under an answer. One string so
// the two can never drift: h-6 (the row the removed Copy button set) + mt-2 gives
// both the same gap from the card above and the same space before the next one.

// One Q&A pair in the usage/history tab. Owns its first-view entrance (question
// enters from the right, answer settles just after) and the answer's
// hover-revealed timestamp. Copying is the tab's own "Copy usage" — there is no
// per-answer copy. Entrance plays only the first time this interaction is seen
// this session — history is read-mostly, so re-viewing must be instant, never a
// re-cascade.

/**
 * A Usage screenshot preview, full size: the window dims and the image scales up
 * from 96%; a click outside it, the close button or Esc puts it away. With more
 * than one, ← → (keys or buttons) step through them. role="dialog" also makes the
 * page's own Esc-to-go-back stand down while this is open.
 */

// 'your_style': the user's own voice, from the writing samples of the mode the
// meeting ran under. Offered (and the default) only when that mode has samples.
type FollowUpTone = 'professional' | 'warm' | 'concise' | 'friendly' | 'your_style';

/**
 * The notes' actions, in the app's Liquid Glass (ui-components/design.md):
 * Regenerate and Show evidence as small clear-glass buttons — the material the
 * Modes Manager's "New Mode" uses, rim only, the page showing through — and,
 * when the meeting looks like another template, a third of the same at the end
 * of the row: "Regenerate notes as …". Show evidence stays clear glass when
 * on; its label and icon turn the Settings toggle's blue. No template name: the
 * suggestion says what would change, and nothing else here needs it.
 *
 * It replaced a row of flat buttons, a pull-down, and a bordered bar. The
 * suggestion was a solid toggle-blue glass button until 2026-09-29; it now
 * matches its neighbours.
 */

// The mode's note-section template is the source of truth for the notes layout
// (Summary on top, then the mode's sections). The imposed Decisions/Action-items/
// Open-questions/Risks blocks are kept in the schema (they power the follow-up draft and
// cross-meeting recall) but are NOT rendered as the primary layout. Set true to surface them.
const SHOW_STRUCTURED_BLOCKS = false;

// The labelled "Next steps" block is switched off (2026-08-24 product decision): it
// restated the action items the notes already carry, so every set of notes and every
// follow-up mail ended with the same list twice. The generator-side switches live in
// electron/services/meeting/MeetingSummaryReducer.ts (INCLUDE_NEXT_STEPS),
// FollowUpDraftGenerator.ts and post-call/PostCallWorkflow.ts — flip all four together.
// This renderer-side one also hides the section on meetings that were ALREADY generated
// and saved with it, which the generator-side switches cannot reach.
const SHOW_NEXT_STEPS = false;

// Matches the next-steps note section across built-in templates and user-authored
// sections: "Next steps", "Owners and next steps", "Asks / next steps",
// "What happens next", "Recommended next step". Mirrors isNextStepsSectionTitle()
// in MeetingSummaryReducer.ts (duplicated, not imported — this is renderer code).
/** "Priya, Rob and 3 others": the call's people for the date line. */
const participantsSummary = (names: string[]): string => {
    if (names.length <= 3) return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    return `${names.slice(0, 2).join(', ')} and ${names.length - 2} others`;
};

// A template section that is itself the Summary ("Summary", "TL;DR"; not "Study
// summary"). The General mode seeded on new installs has one, so drawing the tldr
// as its own Summary above it showed two (2026-10-31). Same test as notepadView.
const isSummarySectionTitle = (title?: string | null): boolean => /^\s*(?:summary|tl;?\s*dr)\s*:?\s*$/i.test(title || '');

const isNextStepsSectionTitle = (title?: string | null): boolean => {
    const t = (title || '').trim();
    if (!t) return false;
    return /next\s*steps?\b/i.test(t) || /^what\s+happens\s+next\b/i.test(t);
};

interface Evidence { speakerId?: string; speakerName?: string; speaker?: string; timestampMs?: number; timestamp?: number; quote?: string; segmentId?: string }
interface FollowUpDraftObj { type?: string; subject?: string; body: string; tone?: string; styled?: boolean }

interface Meeting {
    id: string;
    title: string;
    date: string;
    duration: string;
    summary: string;
    detailedSummary?: {
        overview?: string;
        actionItems: string[];
        keyPoints: string[];
        actionItemsTitle?: string;
        keyPointsTitle?: string;
        sections?: Array<{ title: string; bullets: string[] }>;
        sectionsV3?: Array<{ id: string; title: string; order?: number; bullets: Array<{ id?: string; text: string; confidence?: 'high' | 'medium' | 'low'; evidence?: Evidence[]; fromUserNotes?: boolean }> }>;
        tldr?: string[];
        whatChanged?: string[];
        decisions?: Array<{ id?: string; text: string; owner?: string; timestampMs?: number; confidence: 'high' | 'medium' | 'low'; evidence?: Evidence[] }>;
        actionItemsV3?: Array<{ id?: string; text: string; owner?: string; deadline?: string; sourceTimestampMs?: number; explicitness: 'explicit' | 'inferred'; confidence: 'high' | 'medium' | 'low'; status?: 'open' | 'done' | 'deferred'; evidence?: Evidence[] }>;
        openQuestions?: Array<{ id?: string; text: string; owner?: string; status: 'open' | 'answered' | 'deferred'; confidence?: 'high' | 'medium' | 'low'; evidence?: Evidence[] }>;
        risks?: Array<{ id?: string; text: string; severity: 'low' | 'medium' | 'high'; confidence?: 'high' | 'medium' | 'low'; evidence?: Evidence[] }>;
        timeline?: Array<{ id?: string; timestampMs?: number; title: string; description?: string; type: string; evidence?: Evidence[] }>;
        sourceQuality?: { transcriptCoverage: number; speakerQuality: 'good' | 'mixed' | 'poor'; actionItemConfidence: 'high' | 'medium' | 'low'; warnings: string[] };
        mode?: { selectedModeId?: string; selectedModeName?: string; selectedTemplateType?: string; detectedModeId?: string; detectedModeName?: string; detectedConfidence?: number; summaryModeUsed?: string };
        generation?: { strategy?: string; chunkCount?: number; durationMs?: number; warnings?: string[] };
        speakerLabels?: Record<string, string>;
        /** Who was in the call (the Meet page's participant list), first to join first. */
        callParticipants?: string[];
        /** speaker id → how sure the call's speaking record was of that name (0..1). */
        speakerConfidence?: Record<string, number>;
        /** Names proposed after the meeting for a voice left unnamed; the rename field starts from one. */
        speakerSuggestions?: Array<{ id: string; name: string; certainty?: string; applied?: boolean }>;
        /** After a Resume: voices that came back under a new number, and who from the first part they may be (lib/speakerMerge.ts). */
        speakerMerges?: Array<{ id: string; candidates: string[] }>;
        crossMeeting?: { stillOpen?: string[] };
        recipes?: Record<string, string>;
        /** Set when the user edited these notes by hand (Regenerate asks first). */
        userEditedAt?: number;
        // Phase 7 — PostCallWorkflow enhancements (schema v2). Backend writes
        // these via buildPostCallEnhancements(); UI renders them when present.
        schemaVersion?: number;
        actionItemsStructured?: Array<{
            id: string;
            text: string;
            owner?: string;
            deadline?: string;
            sourceTimestamp?: number;
        }>;
        // V3 follow-up is a structured object; legacy rows stored a plain string.
        followUpDraft?: FollowUpDraftObj | string;
        coachingInsights?: Array<{
            id: string;
            type: string;
            title: string;
            detail: string;
            severity: 'info' | 'opportunity' | 'warning';
            evidence?: string;
        }>;
    };
    transcript?: Array<{
        speaker: string;
        text: string;
        timestamp: number;
        /** Which of the other side's voices said it (speaker_2…), named in speakerLabels; from the call's speaking record. */
        speakerId?: string;
    }>;
    /** The calendar event this meeting was linked to, as kept at the time (attendees, title, times). */
    calendarEventId?: string | null;
    calendarEvent?: CalendarEventSnapshot;
    usage?: Array<{
        type: 'assist' | 'followup' | 'chat' | 'followup_questions';
        timestamp: number;
        question?: string;
        answer?: string;
        items?: string[];
        /** JPEG data-URL previews of the screenshots the answer used (electron usagePreviews.ts). */
        images?: string[];
    }>;
    summaryStatus?: MeetingSummaryStatus;
    /** What the user typed in the notes window during the meeting, exactly as typed. */
    userNotes?: string;
    /** What it was taken on (2026-11-02): decides where Resume lives (meetingResume.ts). None on older meetings. */
    surface?: 'overlay' | 'notepad';
}

// Mirrors SummaryStatus in electron/services/meeting/MeetingSummaryV3.ts. The
// renderer can't import from electron/, so this copy has to move with it; the
// allow-list below is validated against the same set in
// DatabaseManager.updateSummaryStatus.
type MeetingSummaryStatus =
    | 'queued'
    | 'chunking'
    | 'summarizing_chunks'
    | 'reducing'
    | 'validating'
    | 'completed'
    | 'failed';

// Gate the skeleton on the status ALLOW-LIST, never on "the summary is empty".
// Three separate states persist an empty detailedSummary and must not shimmer:
// a failed generation, the zero-eligible "Chat session" path (which is written
// straight to 'completed'), and pre-column rows whose status is undefined.
const SUMMARY_IN_PROGRESS: ReadonlySet<string> = new Set<MeetingSummaryStatus>([
    'queued',
    'chunking',
    'summarizing_chunks',
    'reducing',
    'validating',
]);

/** Matches the Texts-reveal snippet's fixed 200ms `.is-hiding` fade (index.css). */
const FOLLOW_UP_HIDE_MS = 200;

/** The Follow-up email dialog's layer: ShareMenu's dialogs' 400, above the chat overlay's 300. */

/** The text-swap snippet's --text-swap-dur (index.css, .mn-followup). */
const SWAP_MS = 150;

/**
 * A label that swaps in place (transitions.dev text states swap, as keyframes on
 * keyed spans — see .mn-swap in index.css): the old label exits up and blurs,
 * then the new one rises in. `value` keys the swap; `sizers` are every label the
 * slot can show, stacked invisibly so the button holds one width throughout.
 * The first paint never animates.
 */
const SwapText: React.FC<{ value: string; sizers: React.ReactNode[]; children: React.ReactNode }> = ({ value, sizers, children }) => {
    const nodeRef = useRef<React.ReactNode>(children);
    const valueRef = useRef(value);
    const [leaving, setLeaving] = useState<{ key: string; node: React.ReactNode } | null>(null);
    const [swapped, setSwapped] = useState(false);
    useLayoutEffect(() => {
        if (valueRef.current === value) return;
        // nodeRef still holds the previous commit's label (it is updated after paint).
        setLeaving({ key: valueRef.current, node: nodeRef.current });
        valueRef.current = value;
        setSwapped(true);
        const id = setTimeout(() => setLeaving(null), SWAP_MS * 2);
        return () => clearTimeout(id);
    }, [value]);
    useEffect(() => { nodeRef.current = children; });
    return (
        <span className="mn-swap">
            {sizers.map((node, i) => <span key={`z${i}`} aria-hidden="true" className="mn-swap-sizer">{node}</span>)}
            {leaving && <span key={`o${leaving.key}`} aria-hidden="true" className="mn-swap-out">{leaving.node}</span>}
            <span key={`i${value}`} className={swapped ? 'mn-swap-in' : undefined}>{children}</span>
        </span>
    );
};

/** The widest the speaker rename field grows before its text scrolls. */
const SPEAKER_INPUT_MAX_W = 200;

/** The speaker chip ⇄ rename-field morph (--mn-chip-morph-dur in index.css). */
const CHIP_MORPH_MS = 720;

/**
 * The speaker rename field. It is as wide as its text — or, while empty, as the
 * name it replaces, which it shows as the placeholder — so the pill grows and
 * shrinks as you type, easing between widths (.mn-chip-input--animate). It used
 * to be a fixed 112px, which made the pill about four times the chip it opened
 * from. The width is measured off a hidden copy of the text in the same type.
 * The ease is switched on only after the first paint, so the field does not
 * visibly shrink from the browser's default input width as it opens.
 */
const SpeakerNameInput: React.FC<{
    value: string;
    placeholder: string;
    onChange: (value: string) => void;
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}> = ({ value, placeholder, onChange, onKeyDown }) => {
    const mirrorRef = useRef<HTMLSpanElement>(null);
    const [width, setWidth] = useState<number | null>(null);
    const [animate, setAnimate] = useState(false);
    useLayoutEffect(() => {
        const el = mirrorRef.current;
        if (!el) return;
        // +2: room for the caret after the last character (and offsetWidth's
        // rounding). offsetWidth, not a rect: layout px, the unit `width` takes,
        // whatever zoom or transform an ancestor applies.
        setWidth(Math.min(SPEAKER_INPUT_MAX_W, el.offsetWidth + 2));
    }, [value, placeholder]);
    useEffect(() => {
        const id = requestAnimationFrame(() => setAnimate(true));
        return () => cancelAnimationFrame(id);
    }, []);
    return (
        <span className="relative inline-flex">
            <span ref={mirrorRef} aria-hidden="true" className="absolute left-0 top-0 invisible whitespace-pre pointer-events-none text-[11px] font-medium">
                {value || placeholder}
            </span>
            <MeetingInput
                autoFocus
                value={value}
                onChange={e => onChange(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder={placeholder}
                style={width != null ? { width } : undefined}
                className={`meetingus-chip-input min-w-0${animate ? ' mn-chip-input--animate' : ''}`}
            />
        </span>
    );
};

/** The dropdown snippet's --dropdown-close-dur (index.css, .mn-followup). */

// Tone picker for the follow-up draft. Picking a tone rewrites the draft in it.
// Must be a named component (not an IIFE) so React can track its hooks stably.
// It leads the follow-up sheet's toolbar as quiet text with a ^, brightening
// on hover and while open, no fill behind it. Motion is transitions.dev's menu dropdown: the menu grows
// upward from the trigger's corner and closes quicker and quieter than it opens,
// with .is-closing held for the close duration.

/** Google's G (as CalendarSettings' GoogleMark). */

/** Apple Mail's mark (the blue tile, the white envelope), for the macOS Mail row
 *  until the system reports the default mail app's own icon. */

/** Microsoft's four squares, for Outlook (as CalendarSettings' MicrosoftMark). */

// The follow-up sheet's send: "Send with Gmail" and, joined to it, a ^ that
// opens the other ways to send it: Outlook (on the web), and the computer's own
// mail app by its real name and icon (mail-app-info; "Mail app" when the system
// has none to report). One lavender glass pill (.mn-fu-send, index.css); the menu is the tone menu's dropdown, grown upward from the right corner.
// The note the send leaves when Gmail is connected and the To line is empty.


// One placeholder line. Height is the type's cap height, not its line box, and
// the radius is a full pill — it should read as a stroke of text waiting to be
// set, not as a wireframe block. The tone carries the note's own typographic
// hierarchy (see --mn-skel-* in index.css); the breath lives in `.mn-skel`.
const SkeletonLine: React.FC<{
    w: number | string;
    h?: number;
    tone?: 'strong' | 'base' | 'soft';
    className?: string;
}> = ({ w, h = 10, tone = 'base', className = '' }) => (
    <div
        aria-hidden="true"
        className={`mn-skel ${className}`}
        style={{ width: w, height: h, borderRadius: h / 2, background: `var(--mn-skel-${tone})` }}
    />
);

// Ragged line lengths — an even column of identical bars reads as a loading
// widget; prose has a short last line and sentences that don't end together.
const SKELETON_SECTIONS: ReadonlyArray<ReadonlyArray<string>> = [
    ['94%', '77%', '86%'],
    ['90%', '71%', '83%', '62%'],
    ['88%', '58%'],
];

// Document-order text cascade, paced by VISUAL LINE.
//
// It used to be paced per word, with headings costing a fixed block weight, and
// the whole thing normalised into a 620ms cap. Measured on a representative V3
// note (28 visual lines, 153 animated nodes) that produced a 4ms median step
// against a 160ms fade — a 2.5% stagger, which the eye cannot resolve. Every
// word of a bullet therefore arrived together and the note read as it was
// reported: block by block. The cap had silently crushed the cascade it was
// meant to bound.
//
// The unit is now the visual line, measured after layout (see the cadence
// effect), because that is the unit a reader's eye actually moves in. Words
// sharing a line share one delay; the sweep travels DOWN the note rather than
// along it, which is what iOS/macOS text materialisation reads like.
//
// STEP is the natural line-to-line beat. FLOOR is the reason the old pacing
// failed: normalising into a cap with no lower bound lets the step collapse to
// nothing on a long note. Below ~20ms consecutive lines are indistinguishable,
// so the cap yields to the floor and a very long note simply runs a little past
// it — most of that note is off-screen anyway on the fixed 732px panel.
//
// The step also sets the BAND — how many lines are mid-fade at any instant, which
// is FADE / STEP. That ratio, not the step alone, is what decides whether the
// reveal reads as a continuous sweep or as lines popping one after another:
//
//   step 40 / fade 220  →  ~5 lines   a hard edge stepping down the note
//   step 28 / fade 220  →  ~8 lines   a soft gradient
//   step 36 / fade 320  →  ~9 lines   slower, and softer still  ← current
//
// So slowing the reveal down is done by lengthening BOTH together. Raising the
// step alone would make it slower and MORE stepped, which is the opposite of
// seamless. A 22-line note now settles at ~1.4s (was ~1.1s).
const REVEAL_LINE_STEP_MS = 36;
const REVEAL_LINE_STEP_MIN_MS = 20;
const REVEAL_CASCADE_CAP_MS = 1400;

// The longer leg of the per-line animation. MUST stay in step with
// `mn-line-blur` in src/index.css: the teardown timer is derived from it,
// and a timer that fires early snaps the un-revealed tail to full opacity.
const REVEAL_LINE_FADE_MS = 320;

// Lines are ~20px apart at the tightest text size on this panel (measured on the
// follow-up <pre>), so 5px separates real lines while still absorbing the couple
// of pixels a differently-sized inline (<code>, <strong>) can sit off by. It is
// deliberately NOT large enough to need to absorb a bullet dot's `mt-2` offset —
// dots are excluded from measurement and inherit their bullet's first line.
const REVEAL_LINE_TOLERANCE_PX = 5;

// The cascade cannot start at t=0. This component mounts INSIDE Launcher's
// list → notes transition, whose content layer fades in over 340ms after a 150ms
// delay — so a cascade starting immediately runs, and finishes, behind a panel
// the reader cannot see yet. Measured: the first word animated at panel opacity
// 0.00, and every word of a 30-word note had already settled by the time the
// panel reached full opacity at 533ms. The reveal was real and completely
// invisible.
//
// 300ms is the panel's own delay plus roughly half its fade: the first words land
// as the surface becomes legible and the bulk of the wave plays against a fully
// opaque panel, without ever leaving a visible-but-empty note on screen. It also
// suits the other trigger — the placeholder's 260ms defocus finishes just as the
// words begin.
const REVEAL_START_DELAY_MS = 300;

/** Delay for a unit sitting on visual line `lineIndex`. */
const revealDelayMs = (lineIndex: number, stepMs: number) =>
    Math.round(REVEAL_START_DELAY_MS + lineIndex * stepMs);

/** Line-to-line beat for a note of `lineCount` visual lines. The cap bounds the
 *  envelope on ordinary notes; the floor stops it collapsing on long ones. */
const revealStepFor = (lineCount: number) => Math.round(Math.min(
    REVEAL_LINE_STEP_MS,
    Math.max(REVEAL_LINE_STEP_MIN_MS, REVEAL_CASCADE_CAP_MS / Math.max(1, lineCount - 1)),
));

/** What the cadence effect measures: which visual line each animated unit landed
 *  on, plus the beat that spacing implies. `null` until the first layout pass. */
type RevealCadence = { lineOf: number[]; step: number; lineCount: number };

const HANDOFF_EASE = [0.23, 1, 0.32, 1] as [number, number, number, number];

// The pipeline's real stages, in order. The note is never 0% done (work started
// the moment the meeting ended) and never 100% (it isn't saved yet), so the rail
// is scaled across n+1 slots and can only ever move forward.
const SUMMARY_STAGES: ReadonlyArray<MeetingSummaryStatus> = [
    'queued', 'chunking', 'summarizing_chunks', 'reducing', 'validating',
];

/**
 * The Summary tab while the note is still being written. Deliberately shaped
 * like the finished note rather than like a spinner: same overview block, same
 * "Summary" heading, same bullet rhythm, same follow-up card, same line boxes.
 *
 * One intentional divergence from the Company Intel skeleton it's modelled on:
 * that panel prints its section headers as real text because its sections are
 * fixed. A meeting's come from the mode template in `sectionsV3` and are unknown
 * until generation finishes, so every header below "Summary" is a bar rather
 * than a guessed title.
 */
const MeetingNotesSkeleton: React.FC<{
    status: MeetingSummaryStatus | undefined;
    still: boolean;
    t: (text: string) => string;
}> = ({ status, still, t }) => {
    const statusLabel =
        status === 'chunking' ? t('Reading the transcript')
        : status === 'summarizing_chunks' ? t('Summarizing')
        : status === 'reducing' ? t('Pulling it together')
        : status === 'validating' ? t('Checking it against the transcript')
        : t('Writing your notes');

    const stage = SUMMARY_STAGES.indexOf(status as MeetingSummaryStatus);
    const progress = ((stage < 0 ? 0 : stage) + 1) / (SUMMARY_STAGES.length + 1);

    // Sections lift in on a short ease-out stagger, the same beat the real
    // note's cards use. Reduced motion keeps the fade and drops the travel.
    const enter = (i: number) => (still
        ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.2 } }
        : {
            initial: { opacity: 0, y: 8 },
            animate: { opacity: 1, y: 0 },
            transition: { duration: 0.28, ease: [0.23, 1, 0.32, 1] as [number, number, number, number], delay: 0.05 * i },
        });

    // h-[23px] is the real bullet's line box (text-sm x leading-relaxed), so the
    // list keeps its exact height when the sentences arrive — the rows swap in
    // place instead of the page growing under the reader.
    const bullet = (dot: { className?: string; style?: React.CSSProperties }, w: string, key: React.Key) => (
        <li key={key} className="flex items-start gap-3">
            <div className={`mn-skel shrink-0 mt-2 w-1.5 h-1.5 rounded-full ${dot.className ?? ''}`} style={dot.style} />
            <div className="h-[23px] flex items-center min-w-0 flex-1">
                <SkeletonLine w={w} />
            </div>
        </li>
    );

    return (
        // No aria-busy here: it tells assistive tech to hold announcements until
        // it flips to false, and this whole region unmounts the moment the notes
        // land — it would never flip, so the progress label would never be read.
        <div role="status" aria-live="polite" data-generating="true">
            <span className="sr-only">{statusLabel}</span>

            {/* Overview prose + its rule. The real note opens with this block, so
                leaving it out floats everything below it ~240px up the page and
                drops it again the moment the notes land. */}
            <motion.div {...enter(0)} className="pb-5 border-b border-border-subtle" aria-hidden="true">
                {['97%', '99%', '93%', '46%'].map((w, i) => (
                    <div key={i} className="h-[23px] flex items-center">
                        <SkeletonLine w={w} />
                    </div>
                ))}
            </motion.div>

            {/* Sits where the real note's toolbar sits, so nothing jumps when the
                toolbar replaces it. The rail is the honest part: the pipeline
                reports five real stages, so show which one you're on instead of
                a dot that pulses and says nothing. */}
            <motion.div {...enter(1)} className="mt-6 mb-6 flex items-center gap-2.5" aria-hidden="true">
                <div className="h-[3px] w-11 rounded-full overflow-hidden shrink-0" style={{ background: 'var(--mn-skel-base)' }}>
                    <motion.div
                        className="h-full w-full rounded-full bg-accent-primary"
                        style={{ transformOrigin: 'left center' }}
                        initial={{ scaleX: still ? progress : 0 }}
                        animate={{ scaleX: progress }}
                        // Apple's move/reposition spring: critically damped,
                        // response 0.4. No bounce — nothing was flicked, and a
                        // progress rail that overshoots is lying twice.
                        transition={still ? { duration: 0 } : { type: 'spring', bounce: 0, duration: 0.4 }}
                    />
                </div>
                <AnimatePresence initial={false} mode="wait">
                    <motion.span
                        key={statusLabel}
                        initial={still ? { opacity: 0 } : { opacity: 0, y: 3 }}
                        animate={still ? { opacity: 1 } : { opacity: 1, y: 0 }}
                        exit={still ? { opacity: 0 } : { opacity: 0, y: -3 }}
                        transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                        className="text-[11px] font-medium text-text-tertiary"
                    >
                        {statusLabel}
                    </motion.span>
                </AnimatePresence>
            </motion.div>

            {/* "Summary" is the one heading the note always has, so it's real text. */}
            <motion.section {...enter(2)} className="mb-8">
                <h2 className="text-lg font-semibold text-text-primary mb-4">{t('Summary')}</h2>
                <ul className="space-y-3">
                    {SKELETON_SECTIONS[0].map((w, i) => bullet({ className: 'bg-blue-400/70' }, w, i))}
                </ul>
            </motion.section>

            {SKELETON_SECTIONS.slice(1).map((widths, si) => (
                <motion.section key={si} {...enter(3 + si)} className="mb-8">
                    {/* h-7 matches the text-lg heading's line box, so the real title
                        lands without shifting the bullets under it. */}
                    <div className="h-7 flex items-center mb-4">
                        <SkeletonLine w={si === 0 ? 168 : 132} h={13} tone="strong" />
                    </div>
                    <ul className="space-y-3">
                        {widths.map((w, i) => bullet({ style: { background: 'var(--text-secondary)', opacity: 0.5 } }, w, i))}
                    </ul>
                </motion.section>
            ))}

            {/* Follow-up draft — header bar plus the one-line Generate hint. The draft
                itself is written on demand, so the notes never arrive with its card. */}
            <motion.section {...enter(5)} className="mb-8">
                <div className="h-7 flex items-center mb-3">
                    <SkeletonLine w={118} h={13} tone="strong" />
                </div>
                {/* h-5 is the hint's own line box (text-[12.5px] x leading-relaxed). */}
                <div className="h-5 flex items-center">
                    <SkeletonLine w={236} h={9} tone="soft" />
                </div>
            </motion.section>
        </div>
    );
};

/** The tabs, in the order they sit in the tab row — the swap travels by it. */
const NOTES_TABS = ['summary', 'yours', 'transcript'] as const;
type NotesTab = typeof NOTES_TABS[number];

/** How long a transcript line stays marked after an evidence jump lands on it,
 *  before its highlight fades (--mn-hl-out in index.css). Counted from when the
 *  scroll settles: timing it from the click, as before, spent most of it on the
 *  scroll itself. */
const JUMP_HIGHLIGHT_HOLD_MS = 1500;

/** The Summary cards' stagger (--duration-stagger). */
const CARD_STAGGER_MS = 40;

interface MeetingDetailsProps {
    meeting: Meeting;
    onBack: () => void;
    onOpenSettings: () => void;
    /** Open on the Transcript tab, scrolled to the line nearest this timestamp. */
    initialMomentMs?: number;
    /**
     * The "ask about this meeting" chat opened or closed. The host raises this
     * page above its header while it is open, so the chat's dim covers the whole
     * window the way the dim behind Settings and the toasters does.
     */
    onChatOpenChange?: (open: boolean) => void;
    // The Home list reads titles from the DB; tell it to re-read after a rename.
    onTitleSaved?: () => void;
}

const MeetingDetails: React.FC<MeetingDetailsProps> = ({ meeting: initialMeeting, initialMomentMs, onChatOpenChange, onBack, onTitleSaved }) => {
    const t = useT();
    const isLight = useResolvedTheme() === 'light';
    // We need local state for the meeting object to reflect optimistic updates
    const [baseMeeting, setMeeting] = useState<Meeting>(initialMeeting);
    // Earlier versions of the notes (kept by Regenerate), one tab each, and the
    // one shown. Showing a version swaps only the notes; everything else on the
    // page (title, transcript, speaker names) stays the meeting's own.
    const [notesVersions, setNotesVersions] = useState<Array<{ id: number; label: string; createdAt: number; detailedSummary: any }>>([]);
    const [versionKey, setVersionKey] = useState<VersionKey>('current');
    const shownVersion = versionKey === 'current' ? null : (notesVersions.find(v => v.id === versionKey) ?? null);
    const meeting = useMemo<Meeting>(() => (shownVersion
        ? { ...baseMeeting, detailedSummary: { ...shownVersion.detailedSummary, speakerLabels: baseMeeting.detailedSummary?.speakerLabels } }
        : baseMeeting), [baseMeeting, shownVersion]);
    // Changes when what the notes SAY changes (Regenerate keeps the meeting and
    // version, not the words), so the rating reloads for new notes, but not for
    // a follow-up draft or a speaker rename.
        // Thumbs sampling: asked above the current notes while they are new, for
    // about one meeting in ten, the same meetings every time (notesFeedback.ts).
        const [activeTab, setActiveTab] = useState<NotesTab>('summary');
    // How the tab panel arrives after the reader switches tabs (see switchTab):
    // from the side of travel, or a plain fade. null until the first switch, so
    // neither the first paint nor a jump that opens straight onto a tab
    // (initialMomentMs) animates underneath Launcher's own page transition.
    const [tabSwap, setTabSwap] = useState<{ dir: -1 | 1; fadeOnly: boolean } | null>(null);
    // Whether the Summary cards rise in with the note's reveal. True for the
    // first render of the notes in this open; a tab switch turns it off, so a
    // return to Summary never replays it — unless the notes are still being
    // written, in which case they mount fresh when they land and should.
    const [cardsEntrance, setCardsEntrance] = useState(true);
    const mainRef = useRef<HTMLElement | null>(null);
    const transcriptListRef = useRef<HTMLDivElement | null>(null);
        const [isChatOpen, setIsChatOpen] = useState(false);
    // Usage tab: the screenshot preview being viewed full size (UsageImageViewer).
    const [imageViewer, setImageViewer] = useState<{ images: string[]; index: number } | null>(null);
    // The connected calendar account's first name: what the transcript calls the
    // user when the meeting has no saved `me` label (resolveSpeakerName). Null = "Me".
    // Same cleanup as the main process's calendarSpeakerLabels (never an address).
    const [calendarUserName, setCalendarUserName] = useState<string | null>(null);
    useEffect(() => {
        let live = true;
        window.electronAPI?.getCalendarStatus?.()
            .then((s) => {
                // First name only, like the main process's labels (firstNameOf):
                // "Evin", not the account's "Evin John Ignatious".
                const name = (s?.connected ? s.name ?? '' : '').replace(/\s+/g, ' ').trim();
                if (live) setCalendarUserName(name && !name.includes('@') ? name.split(' ')[0].slice(0, 80) : null);
            })
            .catch(() => { if (live) setCalendarUserName(null); });
        return () => { live = false; };
    }, []);
    // Tell the host, and take it back on the way out: the page unmounts with
    // the chat still open when the user goes back to the list.
    // The screenshot viewer rides the same lift: its dim covers the whole window,
    // header included, exactly like the chat's.
    useEffect(() => {
        onChatOpenChange?.(isChatOpen || imageViewer != null);
    }, [isChatOpen, imageViewer, onChatOpenChange]);
    useEffect(() => () => onChatOpenChange?.(false), [onChatOpenChange]);

    // Esc goes back to the meeting list (no visible hint). It yields to anything
    // else Esc should close first: the meeting chat, a field being edited, an open
    // dialog, and — checked after this tick, since Settings and the search pill
    // register their listeners later — any handler that already claimed the key.
    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key !== 'Escape' || e.defaultPrevented || isChatOpen) return;
            // A synthetic Escape dispatched on window has no element target.
            const el = e.target instanceof Element ? e.target : null;
            if (el?.closest('input, textarea, select, [contenteditable="true"]')) return;
            if (document.querySelector('[role="dialog"], [aria-modal="true"]')) return;
            timer = setTimeout(() => { if (!e.defaultPrevented) onBack(); }, 0);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => { window.removeEventListener('keydown', onKeyDown); clearTimeout(timer); };
    }, [isChatOpen, onBack]);

    // Stable client-side keys for the action-item and key-point lists. The
    // persisted shape is string[], so React keyed the rows by index, but the
    // onEnter handler splices a new empty row in mid-list — shifting indices
    // and causing React to reuse the wrong EditableTextBlock instance for the
    // shifted rows (focus, draft text, and selection jump to the wrong row).
    // Same bug class as issue #253; keep the ids array in lockstep with the
    // items array via state updates rather than a ref so React re-renders
    // see the post-splice ordering atomically.
    const [actionItemKeys, setActionItemKeys] = useState<string[]>(() =>
        (initialMeeting.detailedSummary?.actionItems ?? []).map(() => genMessageId()),
    );
    const [keyPointKeys, setKeyPointKeys] = useState<string[]>(() =>
        (initialMeeting.detailedSummary?.keyPoints ?? []).map(() => genMessageId()),
    );

    const isV3Summary = meeting.detailedSummary?.schemaVersion === 3;
    // The user typed notes in the meeting: "Your notes" shows them as typed.
    const hasUserNotes = !!meeting.userNotes?.trim();
    const v3Actions = meeting.detailedSummary?.actionItemsV3 || [];
    const v3Decisions = meeting.detailedSummary?.decisions || [];
    const v3Questions = meeting.detailedSummary?.openQuestions || [];
    const v3Risks = meeting.detailedSummary?.risks || [];
    const v3Tldr = meeting.detailedSummary?.tldr || [];
    const templateHasSummary = (meeting.detailedSummary?.sectionsV3 || []).some((s) => s.bullets?.length > 0 && isSummarySectionTitle(s.title));
    // The notes' sections: the template's, or with no template (no mode active, none picked in
    // the notepad) Decisions and Action items from the call's own lists (fallbackNoteSections).
    const templateSections = meeting.detailedSummary?.sectionsV3 || [];
    const noteSections: typeof templateSections = templateSections.length > 0
        ? templateSections
        : fallbackNoteSections(meeting.detailedSummary as any) as unknown as typeof templateSections;
    const v3WhatChanged = meeting.detailedSummary?.whatChanged || [];
    const v3Mode = meeting.detailedSummary?.mode;
    const v3SummaryStatus = meeting.summaryStatus;
    const hasSummaryContent = Boolean(
        meeting.detailedSummary?.overview?.trim()
        || v3Tldr.length || v3WhatChanged.length || v3Decisions.length || v3Actions.length || v3Questions.length || v3Risks.length
        || noteSections.some((section) => section.bullets.length > 0)
        || (meeting.detailedSummary?.actionItems?.length ?? 0) > 0
        || (meeting.detailedSummary?.keyPoints?.length ?? 0) > 0
        || (meeting.detailedSummary?.actionItemsStructured?.length ?? 0) > 0
        || (meeting.detailedSummary?.crossMeeting?.stillOpen?.length ?? 0) > 0
    );

    // Post-meeting generation state. `isSummaryGenerating` drives the skeleton;
    // `hasRenderableNotes` keeps the failure card off a meeting whose V3 pass
    // failed but whose V2 fallback still produced something worth showing.
    const isSummaryGenerating = SUMMARY_IN_PROGRESS.has(v3SummaryStatus ?? '');
    const hasRenderableNotes = Boolean(
        isV3Summary
        || meeting.detailedSummary?.overview?.trim()
        || (meeting.detailedSummary?.actionItems?.length ?? 0) > 0
        || (meeting.detailedSummary?.keyPoints?.length ?? 0) > 0,
    );
    const showSummaryFailure = v3SummaryStatus === 'failed' && !hasRenderableNotes;


    // Normalize follow-up draft (object in V3, legacy string).
    const rawFollowUp = meeting.detailedSummary?.followUpDraft;
    // An email: plain text on screen, in Copy and in the Gmail link, so model markdown (**Problem:**) is stripped once, here.
    const followUpBody = plainEmailText(typeof rawFollowUp === 'string' ? rawFollowUp : (rawFollowUp?.body || ''));
        const followUpDraftTone = (typeof rawFollowUp === 'string' ? undefined : rawFollowUp?.tone) as FollowUpTone | undefined;
    const hasFollowUpDraft = followUpBody.trim().length > 0;
    // Written in the user's own voice: the samples of the mode this meeting ran
    // under (Modes Manager, "Follow-ups in your style"). No switch: a mode with
    // samples uses them, so there is nothing here to turn off.

    // Regenerate / evidence-jump / speaker-rename UI state.
    const [isRegenerating, setIsRegenerating] = useState(false);
        // Selected follow-up tone, shown in the selector. Seeded from the saved draft's tone.
    const [followUpTone, setFollowUpTone] = useState<FollowUpTone>(followUpDraftTone || 'professional');
    // Whether the mode this meeting ran under (General when none is recorded) has
    // writing samples (Modes Manager): then "Your style" is in the tone list, and
    // the first draft is written in it. Main resolves the mode, as the draft does.
    const followUpStyleModeId: string | undefined = (meeting.detailedSummary as any)?.mode?.selectedModeId;
    const [modeHasStyle, setModeHasStyle] = useState(false);
    // The last Generate / Regenerate of the draft came back without one.
        // The first draft's entrance. 'armed' when the first draft is asked for: once
    // it lands, the "Writing…" line fades out (FOLLOW_UP_HIDE_MS), then 'reveal'
    // brings Subject and the message in (.mn-fu-land). A draft already
    // saved when the notes open never arms, so it never animates.
    const [followUpEntrance, setFollowUpEntrance] = useState<'none' | 'armed' | 'reveal'>('none');
    // Bumped when a Regenerate / tone change rewrites an existing draft, so the new
    // text settles in (the sheet's message is keyed by it) instead of snapping.
        useEffect(() => {
        if (followUpEntrance !== 'armed' || !hasFollowUpDraft) return;
        const id = setTimeout(() => setFollowUpEntrance('reveal'), FOLLOW_UP_HIDE_MS);
        return () => clearTimeout(id);
    }, [followUpEntrance, hasFollowUpDraft]);
    const [showEvidence, setShowEvidence] = useState(false);
    const [pendingScrollTs, setPendingScrollTs] = useState<number | null>(null);
    // "Search past meetings" opens a meeting AT the line that matched: land on the
    // Transcript tab and reuse the evidence jump (scroll + highlight the nearest
    // line). Keyed on the meeting too, so a second hit in another meeting re-jumps.
    useEffect(() => {
        if (typeof initialMomentMs !== 'number') return;
        // Not a swap: this lands during Launcher's page transition.
        setTabSwap(null);
        setActiveTab('transcript');
        setPendingScrollTs(initialMomentMs);
    }, [initialMeeting.id, initialMomentMs]);
    const [editingSpeaker, setEditingSpeaker] = useState<string | null>(null);
    const [speakerDraft, setSpeakerDraft] = useState('');
    // A chip ⇄ rename-field swap morphs one pill in place: whichever arrives
    // starts at the width the other had on screen (@starting-style,
    // .mn-chip-morph-in / -out) and eases to its own. Cleared once the morph is
    // done, so a later remount (a tab switch back) does not replay it.
    const [chipMorph, setChipMorph] = useState<{ id: string; from: number } | null>(null);
    useEffect(() => {
        if (!chipMorph) return;
        const t = setTimeout(() => setChipMorph(null), CHIP_MORPH_MS + 150);
        return () => clearTimeout(t);
    }, [chipMorph]);
    // Armed for exactly one materialisation: on mount when the notes are already
    // there, and again the moment generation finishes. Dropped when the cascade
    // ends, after which React renders plain strings — so no span survives into
    // selection, copy, or a later re-render.
    const [revealing, setRevealing] = useState(false);
    // Measured in a layout pass, not derivable at render time — which line each
    // animated unit landed on once the text had actually wrapped. `null` means
    // "not measured yet": the first pass renders the units held invisible and
    // this effect supplies the delays before the browser ever paints them.
    const [cadence, setCadence] = useState<RevealCadence | null>(null);
    const notesRef = useRef<HTMLDivElement | null>(null);
    const prefersReducedMotion = useReducedMotion();

    useEffect(() => {
        if (isSummaryGenerating || !hasRenderableNotes) { setRevealing(false); setCadence(null); return; }
        setRevealing(true);
        setCadence(null);
    }, [isSummaryGenerating, hasRenderableNotes]);

    // The placeholder defocuses out on this Framer exit, on a layer that unmounts
    // straight after — so it can leave no filter behind — while the note itself
    // materialises word by word underneath (see revealWords / index.css). The
    // words carry the focus work: an additional 6px blur on the whole layer would
    // nest under each word's own 2px blur and compound both.
    //
    // AnimatePresence runs in popLayout mode so the outgoing layer leaves flow on
    // the same frame the exit starts — animating `position` by hand left one frame
    // with BOTH layers in flow, and that momentary reflow was enough to send the
    // tab row's shared-layout indicator flying across the header.
    const handoffExit = prefersReducedMotion
        ? { opacity: 0, transition: { duration: 0.16 } }
        : { opacity: 0, filter: 'blur(6px)', transition: { duration: 0.26, ease: HANDOFF_EASE } };
    const revealOn = revealing && !prefersReducedMotion;

    // ── Cadence measurement ────────────────────────────────────────────────
    // Runs BEFORE paint, so the two passes are invisible: pass 1 renders every
    // animated unit carrying `data-rw` and held at opacity 0 (`.mn-line-hold`),
    // this reads where each one actually landed, and the setState re-render
    // supplies the delays. React owns the spans throughout — nothing is written
    // into the DOM behind its back, so an unrelated re-render mid-cascade cannot
    // strip the delays off again.
    //
    // Measurement is scoped to the NOTES FLOW, and the title is placed ahead of it
    // by construction rather than by geometry. That is not a shortcut — measuring
    // across the two boxes is unsound, in both available coordinate systems:
    //
    //   • Viewport rects: the title lives in a `position: sticky` header. The notes
    //     also land under a reader already watching the placeholder — the other
    //     trigger REVEAL_START_DELAY_MS was tuned for — and by then <main> may be
    //     scrolled. A stuck title does not scroll away, so its rect top lands BELOW
    //     content that precedes it in document order, the monotonic grouping never
    //     advances, and the whole prefix collapses onto one line. Measured at
    //     scrollTop 260: title + both overview lines all arrived together.
    //   • offsetTop: no better. Chrome reports a sticky element's STUCK offset, so
    //     the title measured 352 against the overview's 232 — same collapse, and
    //     the chain walk needed to compare depths buys nothing.
    //
    // Within the notes flow nothing is sticky, so a plain rect delta is exact, and
    // it is a DIFFERENCE — immune to the translate/scale Launcher's page transition
    // may still be applying while this runs. The title is always the line above
    // that flow, which needs no measuring at all.
    useLayoutEffect(() => {
        if (!revealOn) { setCadence(null); return; }
        if (cadence) return;
        const root = notesRef.current;
        if (!root) return;
        const units = root.querySelectorAll<HTMLElement>('[data-rw]');
        if (!units.length) { setCadence({ lineOf: [], step: REVEAL_LINE_STEP_MS, lineCount: 1 }); return; }

        const originTop = root.getBoundingClientRect().top;
        const lineOf: number[] = [];
        // Line 0 is the title, which sits above this flow and is not measured, so
        // the first measured line is line 1.
        let lineIndex = 0;
        let lineTop = -Infinity;
        // Document order is also visual order here, so a top that has moved further
        // down than the tolerance starts a new line and nothing needs sorting.
        for (const unit of units) {
            const top = unit.getBoundingClientRect().top - originTop;
            if (top > lineTop + REVEAL_LINE_TOLERANCE_PX) { lineIndex += 1; lineTop = top; }
            lineOf[Number(unit.dataset.rw)] = lineIndex;
        }
        const lineCount = lineIndex + 1;
        setCadence({ lineOf, step: revealStepFor(lineCount), lineCount });
    }, [revealOn, cadence]);

    // Teardown, derived from the cadence that was actually assigned rather than
    // from a cap — the floor lets a long note run past CAP, and a timer that
    // fires early would drop `revealing`, re-render plain strings, and snap the
    // un-revealed tail to full opacity mid-sweep.
    useEffect(() => {
        if (!revealing || !cadence) return;
        const settles = revealDelayMs(Math.max(0, cadence.lineCount - 1), cadence.step) + REVEAL_LINE_FADE_MS;
        const id = setTimeout(() => setRevealing(false), settles + 80);
        return () => clearTimeout(id);
    }, [revealing, cadence]);

    // The cascade allocator. A plain `let` in the render body: recomputed from
    // scratch on every render, so it needs no ref and is StrictMode-safe. The JSX
    // below is built in document order, so the counter walks the note the way a
    // reader does, and the index it hands out is the key the measured `lineOf`
    // table is read back with.
    let revealSlot = 0;

    /** Props for one animated unit at reveal index `idx`: invisible while the
     *  cadence is being measured, then animating on its measured line. */
    const revealAt = (idx: number): { className: string; style?: React.CSSProperties; 'data-rw'?: number } => {
        if (!cadence) return { className: 'mn-line-hold', 'data-rw': idx };
        return {
            className: 'mn-line-cascade',
            style: { animationDelay: `${revealDelayMs(cadence.lineOf[idx] ?? 0, cadence.step)}ms` },
            'data-rw': idx,
        };
    };

    /** Body text, materialising line by line. The two passes render DIFFERENT
     *  shapes, on purpose:
     *
     *  Pass 1 gives every word its own span, because that is the only way to see
     *  where the text wrapped — the measurement reads one box per word.
     *
     *  Pass 2 emits ONE span per visual line. Once the grouping is known the
     *  per-word spans have no job left, and collapsing them is what makes the
     *  cascade cheap: a representative note goes from 188 animated nodes and 376
     *  running animations to 29 and 58. Measured: the cascade's own frame cost at
     *  the start of the sweep roughly halves. It also looks better — the blur now
     *  covers a whole line as one surface instead of leaving a per-word island at
     *  every space.
     *
     *  Line breaks are preserved because the concatenated text is byte-identical
     *  and inline elements do not affect line breaking; the whitespace a break
     *  falls on is kept with the line before it. */
    const revealWords = (text: string): React.ReactNode => {
        if (!revealOn) return text;
        const runs = splitIntoWordRuns(text);
        if (!cadence) {
            return runs.map((run, i) => (run.isWord
                ? <span key={i} {...revealAt(revealSlot++)}>{run.text}</span>
                : <React.Fragment key={i}>{run.text}</React.Fragment>));
        }
        const out: React.ReactNode[] = [];
        let buf = '';
        let line: number | null = null;
        const flush = () => {
            if (!buf) return;
            out.push(
                <span
                    key={out.length}
                    className="mn-line-cascade"
                    style={{ animationDelay: `${revealDelayMs(line ?? 0, cadence.step)}ms` }}
                >{buf}</span>,
            );
            buf = '';
        };
        for (const run of runs) {
            if (run.isWord) {
                const at = cadence.lineOf[revealSlot++] ?? 0;
                if (line !== null && at !== line) flush();
                line = at;
            }
            buf += run.text;
        }
        flush();
        return out;
    };

    /** The title. It leads the cascade on line 0 by construction: it lives in the
     *  sticky header, a box that cannot be soundly measured against the notes flow
     *  (see the cadence effect), and it is unconditionally the line above it. Takes
     *  no reveal index, because it is never measured. */
    const revealLead = (): { cls: string; style?: React.CSSProperties } => {
        if (!revealOn) return { cls: '' };
        if (!cadence) return { cls: ' mn-line-hold' };
        return { cls: ' mn-line-cascade', style: { animationDelay: `${revealDelayMs(0, cadence.step)}ms` } };
    };

    /** A unit that is measured as a whole — a heading whose words must not be
     *  split. Occupies one line of the cascade. */
    const revealBlock = (): { cls: string; style?: React.CSSProperties; 'data-rw'?: number } => {
        if (!revealOn) return { cls: '' };
        const { className, style, ...rest } = revealAt(revealSlot++);
        return { cls: ` ${className}`, style, ...rest };
    };

    /** A unit that must NOT be measured, because its own box does not sit on the
     *  line it belongs to — the bullet dots carry `mt-2`, which would otherwise
     *  either split a line or force the grouping tolerance wide enough to merge
     *  two real ones. `idx` is the reveal index of the first word of the bullet
     *  text the dot introduces, so the dot lands exactly with it. */
    const revealWith = (idx: number): { cls: string; style?: React.CSSProperties } => {
        if (!revealOn) return { cls: '' };
        if (!cadence) return { cls: ' mn-line-hold' };
        return {
            cls: ' mn-line-cascade',
            style: { animationDelay: `${revealDelayMs(cadence.lineOf[idx] ?? 0, cadence.step)}ms` },
        };
    };

    /** An opacity-only floor under a subtree whose text is wrapped word by word.
     *  It is MEASURED like any other unit — its own box top is the top of its first
     *  line of text, so it clusters onto that line and can only ever hide text that
     *  would otherwise have popped in at t=0.
     *
     *  It deliberately does NOT read `lineOf[revealSlot]`. ReactMarkdown renders in
     *  a child pass, so the word spans inside this container are allocated their
     *  indices long AFTER this function runs — the slot counter here points at an
     *  unrelated later unit, which would hold the overview hidden past its own
     *  words' delays. Measuring the container sidesteps the ordering entirely. */
    const revealGuard = (): { cls: string; style?: React.CSSProperties; 'data-rw'?: number } => {
        if (!revealOn) return { cls: '' };
        const { className, style, ...rest } = revealAt(revealSlot++);
        return { cls: className === 'mn-line-hold' ? ' mn-line-hold' : ' mn-line-guard', style, ...rest };
    };

    /** ReactMarkdown renders the overview, so its text never passed through
     *  `revealWords` and the whole paragraph — the largest slab of prose in the
     *  note — arrived as one block. This maps the string children of every
     *  text-bearing element through the cascade. Elements are visited in render
     *  order, which is document order, so the slot counter stays coherent. */
    const revealMarkdownChildren = (children: React.ReactNode): React.ReactNode => {
        if (!revealOn) return children;
        return React.Children.map(children, (child) =>
            (typeof child === 'string' ? revealWords(child) : child));
    };

    // Keep the view live while the note is still being written. The meeting row
    // changes underneath us — the status advances queued → … → completed and the
    // notes land in one write — but this component seeds from a prop and never
    // re-reads it, and Launcher's `meetings-updated` handler refreshes only the
    // list, not the open meeting. Without this the placeholder would never resolve.
    //
    // Both signals are needed. `meetings-updated` now fires on completion AND on
    // hard failure, which makes both swaps immediate — but the stage advances
    // (queued → chunking → reducing → …) are written straight to SQLite and never
    // broadcast, so on the listener alone the progress rail would sit frozen for
    // the whole generation. The poll reads those, and backstops any notification
    // that never arrives. Both are torn down the moment generation ends.
    useEffect(() => {
        if (!isSummaryGenerating) return;
        let cancelled = false;
        const refresh = async () => {
            try {
                const fresh = await window.electronAPI?.getMeetingDetails?.(meeting.id) as Meeting | undefined;
                if (cancelled || !fresh) return;
                // Re-seed the row-key arrays alongside the notes: they were built
                // from the empty placeholder, so the legacy lists would otherwise
                // render with undefined keys the first time real items arrive.
                if (!SUMMARY_IN_PROGRESS.has(fresh.summaryStatus ?? '')) {
                    setActionItemKeys((fresh.detailedSummary?.actionItems ?? []).map(() => genMessageId()));
                    setKeyPointKeys((fresh.detailedSummary?.keyPoints ?? []).map(() => genMessageId()));
                }
                setMeeting(fresh);
            } catch { /* swallow — the next tick retries */ }
        };
        // Back off rather than stop. Each read here also ends an abandoned
        // generation: get-meeting-details settles a row left "being written" with
        // no pass writing it (#778, MeetingPersistence.settleAbandonedNotes), and a
        // running pass always ends, because each of its calls is time-boxed. A slow
        // one (a long meeting, or the provider fallback chain) can run past ten
        // minutes, so the poll widens to 30s instead of retiring: a view that had
        // stopped listening would keep the placeholder up after the notes landed.
        // Widening costs nothing (a local sqlite read).
        const startedMs = Date.now();
        let timer: ReturnType<typeof setTimeout> | undefined;
        const schedule = () => {
            const delay = Date.now() - startedMs < 600_000 ? 2_000 : 30_000;
            timer = setTimeout(async () => {
                await refresh();
                if (!cancelled) schedule();
            }, delay);
        };
        schedule();
        const off = window.electronAPI?.onMeetingsUpdated?.(() => { void refresh(); });
        return () => { cancelled = true; if (timer) clearTimeout(timer); off?.(); };
    }, [isSummaryGenerating, meeting.id]);

    const loadNotesVersions = async () => {
        try {
            const list = await window.electronAPI?.getMeetingNotesVersions?.(meeting.id);
            setNotesVersions(Array.isArray(list) ? list : []);
        } catch { /* no versions shown */ }
    };
    useEffect(() => {
        setVersionKey('current');
        void loadNotesVersions();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [meeting.id]);

    const reloadMeeting = async () => {
        try {
            const fresh = await window.electronAPI?.getMeetingDetails?.(meeting.id);
            if (fresh) {
                setMeeting(fresh as Meeting);
                // Keep the tone selector in sync with the regenerated draft.
                const fu = (fresh as Meeting).detailedSummary?.followUpDraft;
                const tone = typeof fu === 'string' ? undefined : fu?.tone;
                if (tone === 'professional' || tone === 'warm' || tone === 'concise' || tone === 'friendly' || tone === 'your_style') setFollowUpTone(tone);
            }
        } catch { /* swallow */ }
    };

    // Back to the notepad, and Resume (2026-11-02, services/meeting/meetingResume.ts).
    // Both wait while another meeting runs: it owns the notepad and the microphone.
    const [meetingRunning, setMeetingRunning] = useState(false);
    useEffect(() => {
        const api = window.electronAPI;
        let cancelled = false;
        api?.getMeetingActive?.().then((active) => { if (!cancelled) setMeetingRunning(!!active); }).catch(() => { /* assume none */ });
        const off = api?.onMeetingStateChanged?.((d) => setMeetingRunning(!!d?.isActive));
        return () => { cancelled = true; off?.(); };
    }, []);
    // A resumed meeting is saved again under this id at its Stop: pick up the new
    // notes being written (the generation poll above takes it from there) and the
    // earlier notes kept as a version.
    useEffect(() => {
        if (isSummaryGenerating) return;
        const off = window.electronAPI?.onMeetingsUpdated?.(async () => {
            try {
                const fresh = await window.electronAPI?.getMeetingDetails?.(meeting.id) as Meeting | undefined;
                if (fresh && SUMMARY_IN_PROGRESS.has(fresh.summaryStatus ?? '')) {
                    setMeeting(fresh);
                    void loadNotesVersions();
                }
            } catch { /* the page keeps what it shows */ }
        });
        return () => { off?.(); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isSummaryGenerating, meeting.id]);
    const [resumeBusy, setResumeBusy] = useState(false);
    const [resumeNotice, setResumeNotice] = useState<string | null>(null);
    useEffect(() => {
        if (!resumeNotice) return;
        const timer = setTimeout(() => setResumeNotice(null), 4_000);
        return () => clearTimeout(timer);
    }, [resumeNotice]);
    const resumeProblem = (code?: string): string => (
        code === 'meeting-running' ? t('Stop the meeting that is running first.')
            : code === 'not-found' ? t('This meeting could not be found.')
                    : code === 'mic-permission-denied' ? t('Meetingus needs microphone access to record.')
                        : t('Could not resume this meeting.')
    );
    // Overlay meetings resume here; a notepad meeting resumes in the notepad (and
    // older meetings, which never stored it, count as overlay meetings).
    const resumeOnPage = resumeSpot(baseMeeting.surface) === 'page';
    // Notes still being written do not hold Resume back: the resumed Stop writes
    // them over the whole meeting (meetingResume.resumeBlockReason).
    const resumeDisabled = meetingRunning || resumeBusy;
    const resumeHint = meetingRunning ? t('Stop the meeting that is running first')
        : t('Keep recording into this meeting');
    const resumeMeeting = async () => {
        if (resumeDisabled) return;
        setResumeBusy(true);
        try {
            const result = await resumeSavedMeeting(meeting.id);
            if (!result.success) setResumeNotice(resumeProblem(result.code));
        } catch {
            setResumeNotice(resumeProblem());
        } finally {
            setResumeBusy(false);
        }
    };

    // Set when regenerating AS the auto-detected mode was refused because that mode
    // needs Pro (the same gate as switching to it) — the suggestion then says so
    // instead of spinning and silently doing nothing.
    const [detectedNeedsPro, setDetectedNeedsPro] = useState(false);

    // Regenerate as (2026-10-15): every template the user has, from the Modes
    // Manager. A template main refused for want of Pro (the same gate as the
    // suggestion above, notesTemplateGate.ts) is marked, and the page says so
    // with the way to the plans.
    const [templateModes, setTemplateModes] = useState<Array<{ id: string; name: string; templateType: string }>>([]);
    useEffect(() => {
        let live = true;
        window.electronAPI?.modesGetAll?.()
            .then((list) => { if (live && Array.isArray(list)) setTemplateModes(list.map((m) => ({ id: m.id, name: m.name, templateType: m.templateType }))); })
            .catch(() => { /* no picker */ });
        return () => { live = false; };
    }, []);
    const [templatesNeedingPro, setTemplatesNeedingPro] = useState<ReadonlySet<string>>(() => new Set());
    const [gatedTemplateName, setGatedTemplateName] = useState<string | null>(null);
    // A refusal is only remembered until the plan changes: buying Pro, entering
    // a key, or a trial starting or ending forgets it (main checks again anyway).
    useEffect(() => {
        const forget = () => {
            setTemplatesNeedingPro(new Set());
            setGatedTemplateName(null);
            setDetectedNeedsPro(false);
        };
        const offs = [
            window.electronAPI?.onLicenseStatusChanged?.(forget),
            window.electronAPI?.onTrialStarted?.(forget),
            window.electronAPI?.onTrialEnded?.(forget),
        ];
        return () => { for (const off of offs) { try { off?.(); } catch { /* gone */ } } };
    }, []);

    // Compare (2026-10-15): two versions side by side as A and B, blind until
    // the pick (main: services/meeting/notesCompare.ts).
    const [compare, setCompare] = useState<{ id: string; a: any; b: any } | null>(null);
    const [compareReveal, setCompareReveal] = useState<CompareReveal | null>(null);
        useEffect(() => { setCompare(null); setCompareReveal(null); }, [baseMeeting.id]);

    // Regenerating over notes the user edited asks first (the edits go; the
    // current version stays in its tab). Holds the request until answered.
    const [pendingRegenerate, setPendingRegenerate] = useState<{ target?: string | { templateType?: string; modeId?: string } } | null>(null);

    const handleRegenerate = async (target?: string | { templateType?: string; modeId?: string }, confirmed = false) => {
        if (isRegenerating || !window.electronAPI?.regenerateMeetingSummary) return;
        if (!confirmed && notesWereEdited(baseMeeting.detailedSummary)) {
            setPendingRegenerate({ target });
            return;
        }
        const opts = typeof target === 'string' ? { templateType: target } : target;
        setIsRegenerating(true);
        try {
            const res = await window.electronAPI.regenerateMeetingSummary(
                meeting.id,
                opts && (opts.templateType || opts.modeId) ? opts : undefined,
            );
            if (res?.success) {
                await reloadMeeting();
                await loadNotesVersions();
                setVersionKey('current');
                setGatedTemplateName(null);
                // It went through this time (Pro or a trial since): no longer marked.
                const okId = opts?.modeId;
                if (okId) setTemplatesNeedingPro((prev) => { if (!prev.has(okId)) return prev; const next = new Set(prev); next.delete(okId); return next; });
            } else if (res?.error === 'pro_required') {
                // From the picker: that template is marked and the page says why.
                // Otherwise the suggestion's own refusal, as before.
                const picked = opts?.modeId && opts.modeId !== v3Mode?.detectedModeId
                    ? templateModes.find((m) => m.id === opts.modeId) : undefined;
                if (picked) {
                    setTemplatesNeedingPro((prev) => new Set(prev).add(picked.id));
                    setGatedTemplateName(picked.name);
                } else setDetectedNeedsPro(true);
            }
        } catch { /* swallow */ } finally { setIsRegenerating(false); }
    };

    // ── Editing the follow-up ──
    // The sheet's Subject and message are fields. An edit is saved with the
    // meeting on blur and when the sheet closes; Reset drops it. Both send
    // buttons use the text on screen, edited or not, and tell main it was used:
    // an edited body then becomes a writing sample for "Follow-ups in your
    // style" (one per meeting, outputs/followUpEdit.ts). An edit stays pending
    // (on screen, and in the sends) until main has saved it; a failed save
    // keeps it and says so, with a retry (meeting/outputsView.ts).
            // What the sheet shows and the sends use: the pending edit, else what is saved.

    // Whether the follow-up sends through Gmail (connected in Settings › Connectors), and how far a send got.
    const [gmailSend, setGmailSend] = useState<{ connected: boolean; state: 'idle' | 'confirm' | 'sending' | 'sent'; message?: string }>({ connected: false, state: 'idle' });
    useEffect(() => {
        let live = true;
        // Locked (no Pro or trial: connectors are Pro) sends through Gmail's compose window instead, as when not connected.
        void window.electronAPI?.connectors?.getGmailStatus?.().then((g) => { if (live && g) setGmailSend((cur) => ({ ...cur, connected: !!g.connected && !g.locked })); }).catch(() => {});
        return () => { live = false; };
    }, [meeting.id]);

    // The follow-up's recipients: everyone on the meeting's calendar invite.
        // The sheet's To line: the invite's people to start with, then whatever is
    // typed there. Sends go to the addresses in it (comma or space separated).
    const [fuToDraft, setFuToDraft] = useState<string | null>(null);
            useEffect(() => { setFuToDraft(null); }, [meeting.id]);
            // Gmail's compose window, addressed and filled in, in the calendar's own
    // Google account (followUpRecipients.mjs says why Gmail over mailto).
        // "Send with default client": the system's mail app (Mail, Outlook…), filled in.
        // Outlook on the web's compose window, filled in (the send menu).


    // The header's Follow-up email button. One press is the email: with no draft
    // yet it opens the dialog and starts writing one (in "Your style" or the mode's
    // tone, as Generate did), and the dialog shows it being written.
    const [followUpOpen, setFollowUpOpen] = useState(false);
    // Another meeting: no "Your style" until its own mode answers, never the last one's.
    useEffect(() => { setModeHasStyle(false); }, [meeting.id]);
    // Asked each time the sheet opens (the only place the picker is), so samples
    // added or removed in the Modes Manager since then show (or drop) "Your style".
    useEffect(() => {
        if (!followUpOpen) return;
        let live = true;
        const api = (window.electronAPI as any)?.meetingOutputs;
        if (!api?.getWritingStyleForMeeting) { setModeHasStyle(false); return; }
        api.getWritingStyleForMeeting(meeting.id)
            .then((st: { sampleCount?: number } | null) => { if (live) setModeHasStyle(!!st && (st.sampleCount || 0) > 0); })
            .catch(() => { if (live) setModeHasStyle(false); });
        return () => { live = false; };
    }, [meeting.id, followUpStyleModeId, followUpOpen]);
    // Settings › Advanced › Genie animation: the sheet opens with the genie, or its own scale-up.
        // The computer's own mail app by name and icon, for the send menu; read once,
    // the first time the sheet opens.
    const [mailApp, setMailApp] = useState<{ name: string; icon?: string } | null>(null);
    const mailAppAsked = useRef(false);
    useEffect(() => {
        if (!followUpOpen || mailAppAsked.current) return;
        mailAppAsked.current = true;
        void window.electronAPI?.getMailAppInfo?.().then((info) => { if (info?.name) setMailApp(info); }).catch(() => {});
    }, [followUpOpen]);
        // Regenerate: the email written again from the notes, in the tone on the picker
    // (without it a rewrite fell back to the default and lost a picked tone). It
    // drops unsaved edits and puts the invite's people back on the To line.

    // A rename covers every id the person was saved under (one chip, lib/speakerMerge.ts).
    const handleSaveSpeakerLabel = async (chip: SpeakerChip, name: string) => {
        await saveSpeakerLabels(renameSpeaker(meeting.detailedSummary?.speakerLabels, chip, name));
    };
    const saveSpeakerLabels = async (next: Record<string, string>) => {
        setMeeting(prev => ({ ...prev, detailedSummary: { ...(prev.detailedSummary as any), speakerLabels: next } }));
        setEditingSpeaker(null);
        try {
            const res = await window.electronAPI?.updateMeetingSpeakerLabels?.(meeting.id, next);
            // With "Speaker labels" on, the backend has rewritten the saved notes
            // and action items with the new name — reload so they show it now.
            if (res?.notesUpdated) await reloadMeeting();
        } catch { /* swallow */ }
    };

    // Resolve a transcript segment's display name using saved speaker labels.
    // The mic is always the user: without a saved `me` label (a rename, or the
    // name a newer meeting saved with), it shows the connected calendar
    // account's name, and "Me" when no calendar is connected.
    const resolveSpeakerName = (rawSpeaker: string): string => {
        const labels = meeting.detailedSummary?.speakerLabels || {};
        const lower = (rawSpeaker || '').toLowerCase();
        const id = /^(user|me)$/.test(lower) ? 'me' : (/^(interviewer|them|other|system|assistant)$/.test(lower) ? 'speaker_1' : lower.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'unknown');
        if (labels[id]) return labels[id];
        if (id === 'me') return calendarUserName || 'Me';
        if (id === 'speaker_1') return 'Speaker 1';
        const voice = /^speaker_(\d+)$/.exec(id);
        if (voice) return `Speaker ${voice[1]}`;
        return rawSpeaker || 'Speaker';
    };

    const evidenceTimestamp = (evidence?: Evidence[]): number | undefined => {
        const first = evidence?.[0];
        if (!first) return undefined;
        return typeof first.timestampMs === 'number' ? first.timestampMs : (typeof first.timestamp === 'number' ? first.timestamp : undefined);
    };

    // Transcript timestamps are absolute epoch ms (Date.now()); the earliest segment is the
    // meeting start. Use it to render evidence times as a relative m:ss offset into the meeting.
    const meetingStartMs = React.useMemo(() => {
        const ts = (meeting.transcript || []).map(t => t.timestamp).filter(t => typeof t === 'number' && t > 0);
        return ts.length ? Math.min(...ts) : 0;
    }, [meeting.transcript]);

    // Render a (possibly absolute-epoch) timestamp as a relative m:ss into the meeting.
    const formatEvidenceTime = (ts?: number): string => {
        if (typeof ts !== 'number') return '';
        // Epoch-ms values are huge; subtract meeting start. Already-relative small values pass through.
        const rel = ts > 1e11 && meetingStartMs > 0 ? ts - meetingStartMs : ts;
        return formatDuration(Math.max(0, rel));
    };

    const evidenceLabel = (evidence?: Evidence[]) => {
        const first = evidence?.[0];
        if (!first) return '';
        const time = formatEvidenceTime(evidenceTimestamp(evidence));
        const rawWho = first.speakerName || first.speaker || '';
        // Evidence saved before the user was named says "Me": show it the way the transcript does.
        const who = /^(me|user)$/i.test(rawWho.trim()) ? resolveSpeakerName('me') : rawWho;
        const quote = first.quote ? `“${first.quote}”` : '';
        return [time, who, quote].filter(Boolean).join(' · ');
    };

    // A tab switch the reader asked for. The new tab eases in from the side of
    // travel — a tab to the right comes in from the right — and the Summary
    // cards stand down until the notes next arrive for real.
    const switchTab = (next: NotesTab) => {
        if (next === activeTab) return;
        const dir = NOTES_TABS.indexOf(next) > NOTES_TABS.indexOf(activeTab) ? 1 : -1;
        const fadeOnly = false;
        const swap = () => {
            setTabSwap({ dir, fadeOnly });
            setCardsEntrance(isSummaryGenerating);
            setActiveTab(next);
        };
        // Leaving Transcript mid-jump drops the jump: its effect's cleanup only
        // cancels the hold, so a still-pending line would skip the next tab's
        // scroll-to-top and be scrolled to and re-marked on the way back.
        const main = mainRef.current;
        if (next !== 'transcript' && pendingScrollTs != null && main) {
            setPendingScrollTs(null);
            // And stop its glide first. A smooth scroll outlives the tab swap and
            // the scroll-to-top: the new tab read 0 for a frame, then the glide
            // carried it to its bottom (measured: Usage at 78px, its max). Any
            // instant scroll stops it, but only if that stop reaches the
            // compositor BEFORE the content changes — issued in the same frame as
            // the swap it is lost. So stop now and swap on the next frame (0px).
            main.scrollBy({ top: 0, behavior: 'instant' });
            requestAnimationFrame(swap);
            return;
        }
        swap();
    };

    // Each tab opens at its top: a scrolled Summary used to open Transcript part
    // way down. A layout effect, so it lands before the new tab paints. Skipped
    // for an evidence jump, which scrolls to its line instead. (A jump still
    // gliding when the reader leaves is stopped in switchTab, not here.)
    useLayoutEffect(() => {
        if (pendingScrollTs == null && mainRef.current) mainRef.current.scrollTop = 0;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeTab]);

    // Evidence jump: bring the matched line to the middle of the view, then hold
    // its highlight for JUMP_HIGHLIGHT_HOLD_MS once the scroll has settled. An
    // effect rather than the callback ref it used to be — a new ref function on
    // every render re-ran scrollIntoView and queued another timer each time.
    //
    // "Settled" is read off the scroll position, frame by frame, not off
    // `scrollend`: that event can be stale — queued by a scroll that ended just
    // before the click — and one arriving before the smooth scroll had begun cut
    // the hold short (measured: the highlight left ~150ms after landing). A
    // position still for 4 frames and 100ms has landed; that also covers a line
    // already in the middle, which never scrolls at all.
    useEffect(() => {
        if (pendingScrollTs == null || activeTab !== 'transcript') return;
        const main = mainRef.current;
        const row = transcriptListRef.current?.querySelector<HTMLElement>('[data-jump-target]');
        if (!main || !row) return;
        let hold: ReturnType<typeof setTimeout> | undefined;
        let raf = 0;
        const startedAt = performance.now();
        let lastTop = main.scrollTop;
        let stillSince = startedAt;
        let stillFrames = 0;
        const watch = (now: number) => {
            const top = main.scrollTop;
            if (top !== lastTop) { lastTop = top; stillSince = now; stillFrames = 0; }
            else stillFrames += 1;
            if ((stillFrames >= 4 && now - stillSince >= 100) || now - startedAt > 3000) {
                hold = setTimeout(() => setPendingScrollTs(null), JUMP_HIGHLIGHT_HOLD_MS);
                return;
            }
            raf = requestAnimationFrame(watch);
        };
        row.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
        raf = requestAnimationFrame(watch);
        return () => { cancelAnimationFrame(raf); clearTimeout(hold); };
    }, [pendingScrollTs, activeTab, prefersReducedMotion]);

    // Jump to the transcript tab and scroll to the segment nearest an evidence timestamp.
    const jumpToEvidence = (evidence?: Evidence[]) => {
        const ts = evidenceTimestamp(evidence);
        if (typeof ts !== 'number') return;
        switchTab('transcript');
        setPendingScrollTs(ts);
    };



    // Share › Copy: the tab you are on, as text. True once it is on the clipboard
    // (the Share button then reads "Copied" for a moment).

    // UPDATE HANDLERS
    const handleTitleSave = async (newTitle: string) => {
        setMeeting(prev => ({ ...prev, title: newTitle }));
        if (window.electronAPI?.updateMeetingTitle) {
            await window.electronAPI.updateMeetingTitle(meeting.id, newTitle);
            onTitleSaved?.();
        }
    };


    const handleActionItemSave = async (index: number, newVal: string) => {
        const newItems = [...(meeting.detailedSummary?.actionItems || [])];
        if (!newVal.trim()) {
            // Optional: Remove empty items? For now just keep empty or update
        }
        newItems[index] = newVal;

        setMeeting(prev => ({
            ...prev,
            detailedSummary: {
                ...prev.detailedSummary!,
                actionItems: newItems
            }
        }));

        if (window.electronAPI?.updateMeetingSummary) {
            await window.electronAPI.updateMeetingSummary(meeting.id, { actionItems: newItems });
        }
    };

    const handleKeyPointSave = async (index: number, newVal: string) => {
        const newItems = [...(meeting.detailedSummary?.keyPoints || [])];
        newItems[index] = newVal;

        setMeeting(prev => ({
            ...prev,
            detailedSummary: {
                ...prev.detailedSummary!,
                keyPoints: newItems
            }
        }));

        if (window.electronAPI?.updateMeetingSummary) {
            await window.electronAPI.updateMeetingSummary(meeting.id, { keyPoints: newItems });
        }
    };


    // The Summary cards' entrance: rides the note's reveal (REVEAL_START_DELAY_MS)
    // on a short stagger, only while `cardsEntrance` holds (see its declaration).
    let cardSlot = 0;
    const cardIn = (): { className: string; style?: React.CSSProperties } => {
        if (!cardsEntrance || prefersReducedMotion) return { className: '' };
        return { className: ' mn-card-in', style: { animationDelay: `${REVEAL_START_DELAY_MS + CARD_STAGGER_MS * cardSlot++}ms` } };
    };

    // Dark theme sits on the elevated grey (#151515) rather than the near-black
    // --bg-secondary, matching the Launcher hero section. Light theme is unchanged.
    // mn-root carries the page's motion variables (index.css).
    return (
        <Tabs
            variant="secondary"
            selectedKey={activeTab}
            keyboardActivation="manual"
            onSelectionChange={(key) => {
                const tab = NOTES_TABS.find(tab => tab === key);
                if (tab) switchTab(tab);
            }}
            className="meetingus-meeting-details mn-root h-full w-full flex flex-col bg-bg-primary text-text-secondary font-sans overflow-hidden"
        >
            <main ref={mainRef} className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain custom-scrollbar">
                <header className="meetingus-meeting-header sticky top-0 z-20">
                    <div className="meetingus-meeting-shell meetingus-meeting-header-inner">
                        <div className="meetingus-meeting-meta">
                            <MeetingButton
                                variant="ghost"
                                size="sm"
                                tooltip={t("Back")}
                                onPress={onBack}
                                className="meetingus-meeting-back"
                            >
                                <ArrowLeft size={16} aria-hidden="true" />
                            </MeetingButton>
                            <span className="meetingus-meeting-date">
                                {new Date(meeting.date).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
                                {meeting.detailedSummary?.callParticipants && meeting.detailedSummary.callParticipants.length > 0 && (
                                    <span title={meeting.detailedSummary.callParticipants.join(', ')}>
                                        {' · '}{t('With')} {participantsSummary(meeting.detailedSummary.callParticipants)}
                                    </span>
                                )}
                            </span>
                            {resumeOnPage && !isChatOpen && (
                                <span className="meetingus-meeting-meta-action" aria-busy={resumeBusy || undefined}>
                                    <MeetingButton
                                        variant="secondary"
                                        size="sm"
                                        onPress={() => { void resumeMeeting(); }}
                                        isDisabled={resumeDisabled}
                                        aria-label={t('Resume')}
                                        tooltip={resumeHint}
                                    >
                                        <Play size={14} aria-hidden="true" />
                                        {t('Resume')}
                                    </MeetingButton>
                                </span>
                            )}
                        </div>

                        <div className="meetingus-meeting-title">
                            <AnimatePresence initial={false} mode="popLayout">
                                {isSummaryGenerating ? (
                                    <motion.div
                                        key="title-generating"
                                        className="h-11 flex items-center"
                                        aria-hidden="true"
                                        exit={handoffExit}
                                    >
                                        <SkeletonLine w={260} h={22} tone="strong" />
                                    </motion.div>
                                ) : (
                                    <motion.div key="title" title={plainMeetingTitle(meeting.title)} {...(() => { const r = revealLead(); return { className: r.cls.trim() || undefined, style: r.style }; })()}>
                                        <EditableTextBlock
                                            initialValue={plainMeetingTitle(meeting.title)}
                                            onSave={handleTitleSave}
                                            tagName="h1"
                                            className="meetingus-meeting-title-text"
                                            multiline={false}
                                        />
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        {resumeNotice && (
                            <p role="status" className="meetingus-meeting-notice">{resumeNotice}</p>
                        )}

                        <div className="meetingus-meeting-toolbar">
                            <Tabs.ListContainer data-guide="meeting-tabs" className="meetingus-meeting-tabs">
                                <Tabs.List aria-label={t('Meeting details')}>
                                    {NOTES_TABS.filter(tab => tab !== 'yours' || hasUserNotes).map((tab) => (
                                        <Tabs.Tab key={tab} id={tab} className="meetingus-meeting-tab">
                                            {tab === 'summary' ? t('Summary') : tab === 'yours' ? t('Your notes') : tab === 'transcript' ? t('Transcript') : t('Usage')}
                                            <Tabs.Indicator />
                                        </Tabs.Tab>
                                    ))}
                                </Tabs.List>
                            </Tabs.ListContainer>
                        </div>
                    </div>
                </header>

                <div className="meetingus-meeting-shell meetingus-meeting-content">
                    <Tabs.Panel
                        key={activeTab}
                        id={activeTab}
                        className={`space-y-8${tabSwap ? (tabSwap.fadeOnly ? ' mn-tab-in--fade' : ' mn-tab-in') : ''}`}
                        style={tabSwap && !tabSwap.fadeOnly
                            ? { '--mn-tab-from': `calc(var(--mn-tab-distance) * ${tabSwap.dir})` } as React.CSSProperties
                            : undefined}
                    >
                        {/* Using standard divs for content, framer motion for layout */}
                        {activeTab === 'summary' && (
                        <div className="relative">
                        <AnimatePresence initial={false} mode="popLayout">
                        {isSummaryGenerating ? (
                            <motion.div
                                key="generating"
                                exit={handoffExit}
                            >
                                <MeetingNotesSkeleton
                                    status={v3SummaryStatus}
                                    still={Boolean(prefersReducedMotion)}
                                    t={t}
                                />
                            </motion.div>
                        ) : showSummaryFailure ? (
                            /* Generation failed with nothing to fall back on. The transcript
                               is already saved, and regenerateSavedMeeting only needs that —
                               so the retry is real, not a dead-end message. */
                            <motion.div
                                key="failed"
                                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                                animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                                transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
                                className={`px-4 py-5 rounded-[10px] border ${isLight ? 'border-black/[0.08] bg-black/[0.015]' : 'border-white/10 bg-white/[0.02]'}`}
                            >
                                <p className="text-sm font-semibold text-text-primary mb-1">{t("Notes couldn't be generated")}</p>
                                <p className="text-[12.5px] text-text-secondary leading-relaxed mb-4">
                                    {t('The full transcript is saved — you can generate the notes again.')}
                                </p>
                                <MeetingButton
                                    type="button"
                                    size="sm"
                                    onPress={() => handleRegenerate()}
                                    isDisabled={isRegenerating}
                                >
                                    <RefreshCw
                                        className={`w-3.5 h-3.5 shrink-0 ${isRegenerating && !prefersReducedMotion ? 'animate-spin' : ''}`}
                                        strokeWidth={2}
                                    />
                                    <SwapText value={isRegenerating ? 'busy' : 'idle'} sizers={[t('Try again'), t('Generating…')]}>
                                        {isRegenerating ? t('Generating…') : t('Try again')}
                                    </SwapText>
                                </MeetingButton>
                            </motion.div>
                        ) : hasSummaryContent ? (
                            <motion.div
                                key="notes"
                                ref={notesRef}
                                className={revealing && prefersReducedMotion ? 'mn-reveal-reduced' : undefined}
                            >

                                {/* Overview — the largest slab of prose in the note, and the one that made
                                    the old cascade read as "block by block": it renders through ReactMarkdown,
                                    so its text never passed through revealWords and the whole paragraph
                                    arrived on a single delay. The overrides below route every element's string
                                    children through the cascade, so it now sweeps line by line like the rest.

                                    The container keeps an OPACITY-ONLY guard on the first of those lines. It is
                                    not decoration: react-markdown can emit text this component does not override
                                    (a table cell, a code span), and anything unwrapped would otherwise sit at
                                    full opacity from the very first frame while the prose around it swept in —
                                    which reads worse than the block reveal being replaced. Opacity only, because
                                    a blur here would nest under each word's own blur and compound both. */}
                                {meeting.detailedSummary?.overview && (() => { const g = revealGuard(); return (
                                <div className={`pb-5 prose prose-sm max-w-none${g.cls}`} style={g.style} data-rw={g['data-rw']}>
                                    <ReactMarkdown
                                        remarkPlugins={[remarkGfm]}
                                        components={{
                                            img: MarkdownImage,
                                            h1: ({ node, children, ...props }) => <h1 className="text-xl font-bold text-text-primary mt-4 mb-2" {...props}>{revealMarkdownChildren(children)}</h1>,
                                            h2: ({ node, children, ...props }) => <h2 className="text-lg font-semibold text-text-primary mt-4 mb-2" {...props}>{revealMarkdownChildren(children)}</h2>,
                                            h3: ({ node, children, ...props }) => <h3 className="text-base font-semibold text-text-primary mt-3 mb-1" {...props}>{revealMarkdownChildren(children)}</h3>,
                                            p: ({ node, children, ...props }) => <p className="text-sm text-text-secondary leading-relaxed mb-2" {...props}>{revealMarkdownChildren(children)}</p>,
                                            ul: ({ node, ...props }) => <ul className="list-disc ml-4 mb-2 space-y-1" {...props} />,
                                            ol: ({ node, ...props }) => <ol className="list-decimal ml-4 mb-2 space-y-1" {...props} />,
                                            li: ({ node, children, ...props }) => <li className="text-sm text-text-secondary" {...props}>{revealMarkdownChildren(children)}</li>,
                                            em: ({ node, children, ...props }) => <em {...props}>{revealMarkdownChildren(children)}</em>,
                                            strong: ({ node, children, ...props }) => <strong className="font-semibold text-text-primary" {...props}>{revealMarkdownChildren(children)}</strong>,
                                            a: ({ node, children, ...props }) => <a className="text-accent-primary hover:underline" {...props} target="_blank" rel="noopener noreferrer">{revealMarkdownChildren(children)}</a>,
                                            ...makeTableComponents('text-sm leading-relaxed'),
                                        }}
                                    >
                                        {meeting.detailedSummary?.overview || ''}
                                    </ReactMarkdown>
                                </div>
                                ); })()}

                                {/* V3 — product-grade structured notes: fast skim, decisions, actions, open questions, risks, quality.
                                    The four callout cards below form one coherent family: same radius, padding, icon
                                    treatment and type scale. They rise in with the note's reveal on a short stagger
                                    (cardIn / .mn-card-in), and only then — never on a return to this tab. */}

                                {/* 1. Source quality — severity-aware. Benign cleanup notes (segments removed/cleaned)
                                    read as quiet info; genuine concerns (speaker labels, coverage, "verify") stay amber. */}
                                {/* 1. Source quality warning */}
                                {isV3Summary && (() => {
                                    const sqWarnings = meeting.detailedSummary?.sourceQuality?.warnings ?? [];
                                    const realIssues = sqWarnings.filter(w => !isHiddenQualityNote(w));
                                    if (realIssues.length === 0) return null;
                                    const c = cardIn();
                                    return (
                                        <div
                                            className={`mb-4 flex items-start gap-2.5 px-4 py-3 rounded-lg bg-white/[0.08]${c.className}`}
                                            style={c.style}
                                        >
                                            <Info className="w-3.5 h-3.5 text-text-tertiary shrink-0 mt-[1px]" strokeWidth={2} />
                                            <div className="space-y-0.5">
                                                {realIssues.map((w, i) => (
                                                    <p key={i} className="text-[12.5px] text-text-secondary leading-snug">{w}</p>
                                                ))}
                                            </div>
                                        </div>
                                    );
                                })()}

                                {isV3Summary && v3SummaryStatus && v3SummaryStatus !== 'completed' && (
                                    <p className="meetingus-meeting-status">
                                        {v3SummaryStatus.replace(/_/g, ' ')}
                                    </p>
                                )}

                                {/* New notes ask for a rating up here for about one meeting in ten
                                    (notesFeedback.ts, by the meeting's id); otherwise the quiet
                                    row stays at the end of the notes. */}

                                {/* 4. Cross-meeting recall — still-open carryover from prior meetings (Phase 13). */}
                                {isV3Summary && meeting.detailedSummary?.crossMeeting?.stillOpen && meeting.detailedSummary.crossMeeting.stillOpen.length > 0 && (() => { const c = cardIn(); return (
                                    <section
                                        className={`mb-6 px-4 py-3.5 rounded-lg bg-white/[0.08]${c.className}`}
                                        style={c.style}
                                    >
                                        <div className="flex items-center gap-2 mb-2.5">
                                            <History className="w-3.5 h-3.5 text-text-tertiary shrink-0" strokeWidth={2} />
                                            <p className="mb-2.5 text-xs font-medium text-text-tertiary">{t('From earlier meetings')}</p>
                                        </div>
                                        <ul className="space-y-2">
                                            {meeting.detailedSummary.crossMeeting.stillOpen.map((line, i) => (
                                                <li key={i} className="flex items-start gap-2.5 text-[12.5px] text-text-secondary leading-snug">
                                                    <span className="mt-[7px] w-[3px] h-[3px] rounded-full bg-text-tertiary shrink-0" />
                                                    <span>{line}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                ); })()}

                                {/* Summary on top — outcome-first, grounded. Then the mode's template sections below. */}
                                {isV3Summary && v3Tldr.length > 0 && !templateHasSummary && (() => { const h = revealBlock(); return (
                                    <section className="mb-8">
                                        <h2 className={`text-lg font-semibold text-text-primary mb-4${h.cls}`} style={h.style} data-rw={h['data-rw']}>{t('Summary')}</h2>
                                        <ul className="space-y-3">
                                            {v3Tldr.map((item, i) => {
                                                // The dot rides the first word of its own bullet (see revealWith):
                                                // its `mt-2` box would otherwise measure as a line of its own.
                                                const dot = revealWith(revealSlot);
                                                return (
                                                <li key={i} className="flex items-start gap-3 group">
                                                    <div
                                                        className={`meetingus-note-dot${dot.cls}`}
                                                        style={dot.style}
                                                    />
                                                    <p className="text-sm text-text-secondary leading-relaxed">{revealWords(item)}</p>
                                                </li>
                                                );
                                            })}
                                        </ul>
                                    </section>
                                ); })()}

                                {/* The mode's note-section TEMPLATE — the primary notes layout (e.g. Questions and
                                    responses, Discovery, Action items). Rendered right under Summary, in template order.
                                    Empty sections are dropped server-side. With no template, Decisions and Action items. */}
                                {isV3Summary && noteSections.length > 0 && (
                                    <>
                                        {noteSections
                                            .filter(section => SHOW_NEXT_STEPS || !isNextStepsSectionTitle(section.title))
                                            .map((section) => {
                                            const h = revealBlock();
                                            return (
                                            <section key={section.id} className="mb-8">
                                                <h2 className={`text-lg font-semibold text-text-primary mb-4${h.cls}`} style={h.style} data-rw={h['data-rw']}>{section.title}</h2>
                                                <ul className="space-y-3">
                                                    {section.bullets.map((bullet, i) => {
                                                        const dot = revealWith(revealSlot);
                                                        return (
                                                        <li key={bullet.id || i} className="group/note flex items-start gap-3">
                                                            {/* The colour rides a style object, not `bg-text-secondary/60`:
                                                                `text-secondary` is a bare var() reference, so Tailwind cannot
                                                                recompute its alpha and that utility compiled to NOTHING —
                                                                every bullet in the mode's note sections rendered with an
                                                                invisible dot. Same token, alpha applied where it works. */}
                                                            <div
                                                                className={`meetingus-note-dot${dot.cls}`}
                                                                // The alpha rides IN the colour rather than on `opacity`: the
                                                                // reveal animates opacity 0 → 1 with fill-mode `both`, so an
                                                                // `opacity: 0.6` here would be overridden to 1 for as long as the
                                                                // animation is applied and then snap back when the class drops.
                                                                style={dot.style}
                                                            />
                                                            <div className="min-w-0 flex-1">
                                                                {/* A line built on the user's own notes reads in the primary
                                                                    text colour; one written from the transcript keeps the
                                                                    secondary grey every line had before. */}
                                                                <p className={`text-sm leading-relaxed ${bullet.fromUserNotes ? 'text-text-primary' : 'text-text-secondary'}`}>{revealWords(bullet.text)}</p>
                                                                {/* Always mounted, grown open by Show evidence (.mn-ev), so the
                                                                    note opens up rather than every bullet jumping a line in one
                                                                    frame; inert while closed keeps it out of the tab order. The
                                                                    old mt-1 is padding inside the clip, and the focus ring is
                                                                    drawn inside the button where the clip cannot cut it. */}
                                                                {evidenceLabel(bullet.evidence) && (
                                                                    <div className="mn-ev" data-open={showEvidence} inert={!showEvidence}>
                                                                        <div className="mn-ev-inner">
                                                                            <div className="pt-1">
                                                                                <MeetingButton type="button" size="sm" variant="ghost" onPress={() => jumpToEvidence(bullet.evidence)}>↳ {evidenceLabel(bullet.evidence)}</MeetingButton>
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                )}
                                                            </div>
                                                            {/* Source: the transcript around this line's moment. */}
                                                                                                                    </li>
                                                        );
                                                    })}
                                                </ul>
                                            </section>
                                            ); })}
                                    </>
                                )}

                                {/* Thumbs up / down on the notes shown, kept on this machine. */}

                                {/* SHOW_STRUCTURED_BLOCKS: the mode's note-section TEMPLATE is the source of truth, so the
                                    imposed What-changed/Decisions/Actions/Questions/Risks blocks are NOT rendered as the
                                    primary layout (they remain in the schema, powering the follow-up draft + cross-meeting
                                    recall). Flip to true to surface them again. */}
                                {SHOW_STRUCTURED_BLOCKS && isV3Summary && v3WhatChanged.length > 0 && (
                                    <section className="mb-8">
                                        <h2 className="text-lg font-semibold text-text-primary mb-4">{t('What changed')}</h2>
                                        <ul className="space-y-3">
                                            {v3WhatChanged.map((item, i) => (
                                                <li key={i} className="flex items-start gap-3 group">
                                                    <div className="meetingus-note-dot" />
                                                    <p className="text-sm text-text-secondary leading-relaxed">{item}</p>
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                )}

                                {SHOW_STRUCTURED_BLOCKS && isV3Summary && v3Decisions.length > 0 && (
                                    <section className="mb-8">
                                        <h2 className="text-lg font-semibold text-text-primary mb-4">{t('Decisions')}</h2>
                                        <ul className="space-y-3">
                                            {v3Decisions.map((item, i) => (
                                                <li key={item.id || i} className="p-3 rounded-[10px] border border-white/10 bg-white/[0.02]">
                                                    <div className="flex items-start gap-3">
                                                        <div className="meetingus-note-dot" />
                                                        <div className="min-w-0 flex-1">
                                                            <p className="text-sm text-text-secondary leading-relaxed">{item.text}</p>
                                                            <p className="text-[11px] text-text-tertiary mt-1">
                                                                {item.owner && <span>{item.owner} · </span>}
                                                                <span>{item.confidence} {t('confidence')}</span>
                                                            </p>
                                                            {showEvidence && evidenceLabel(item.evidence) && (
                                                                <MeetingButton type="button" size="sm" variant="ghost" onPress={() => jumpToEvidence(item.evidence)} className="mt-1">↳ {evidenceLabel(item.evidence)}</MeetingButton>
                                                            )}
                                                        </div>
                                                    </div>
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                )}

                                {SHOW_STRUCTURED_BLOCKS && isV3Summary && v3Actions.length > 0 && (
                                    <section className="mb-8">
                                        <h2 className="text-lg font-semibold text-text-primary mb-4">{t('Action Items')}</h2>
                                        <ul className="space-y-3">
                                            {v3Actions.map((item, i) => (
                                                <li key={item.id || i} className="p-3 rounded-[10px] border border-emerald-400/20 bg-emerald-500/[0.03]">
                                                    <div className="flex items-start gap-3">
                                                        <div className="meetingus-note-dot" />
                                                        <div className="min-w-0 flex-1">
                                                            <p className="text-sm text-text-secondary leading-relaxed">{item.text}</p>
                                                            <p className="text-[11px] text-text-tertiary mt-1 flex flex-wrap gap-x-1">
                                                                {item.owner && <span className="font-medium">{item.owner}</span>}
                                                                {item.deadline && <span>{t('by')} {item.deadline}</span>}
                                                                <span className={`px-1.5 py-0.5 rounded border ${item.explicitness === 'explicit' ? 'border-emerald-400/30 text-emerald-400' : 'border-amber-400/30 text-amber-400'}`}>{item.explicitness}</span>
                                                                <span>{item.confidence} {t('confidence')}</span>
                                                            </p>
                                                            {showEvidence && evidenceLabel(item.evidence) && (
                                                                <MeetingButton type="button" size="sm" variant="ghost" onPress={() => jumpToEvidence(item.evidence)} className="mt-1">↳ {evidenceLabel(item.evidence)}</MeetingButton>
                                                            )}
                                                        </div>
                                                    </div>
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                )}

                                {SHOW_STRUCTURED_BLOCKS && isV3Summary && v3Questions.length > 0 && (
                                    <section className="mb-8">
                                        <h2 className="text-lg font-semibold text-text-primary mb-4">{t('Open Questions')}</h2>
                                        <ul className="space-y-3">
                                            {v3Questions.map((item, i) => (
                                                <li key={item.id || i} className="flex items-start gap-3 group">
                                                    <div className="mt-2 w-1.5 h-1.5 rounded-full bg-yellow-500/80 shrink-0" />
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm text-text-secondary leading-relaxed">{item.text}</p>
                                                        <p className="text-[11px] text-text-tertiary mt-0.5">{item.status}{item.owner ? ` · ${item.owner}` : ''}{evidenceLabel(item.evidence) ? ` · ${evidenceLabel(item.evidence)}` : ''}</p>
                                                    </div>
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                )}

                                {SHOW_STRUCTURED_BLOCKS && isV3Summary && v3Risks.length > 0 && (
                                    <section className="mb-8">
                                        <h2 className="text-lg font-semibold text-text-primary mb-4">{t('Risks / Blockers')}</h2>
                                        <ul className="space-y-3">
                                            {v3Risks.map((item, i) => (
                                                <li key={item.id || i} className="p-3 rounded-[10px] border border-red-400/20 bg-red-500/[0.03]">
                                                    <p className="text-sm text-text-secondary leading-relaxed">{item.text}</p>
                                                    <p className="text-[11px] text-text-tertiary mt-1">{item.severity} {t('severity')}{evidenceLabel(item.evidence) ? ` · ${evidenceLabel(item.evidence)}` : ''}</p>
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                )}

                                {/* Action Items - Only show if there are items */}
                                {!isV3Summary && meeting.detailedSummary?.actionItems && meeting.detailedSummary.actionItems.length > 0 && (
                                    <section className="mb-8">
                                        <div className="flex items-center justify-between mb-4">
                                            <EditableTextBlock
                                                initialValue={meeting.detailedSummary?.actionItemsTitle || t('Action Items')}
                                                onSave={(val) => {
                                                    setMeeting(prev => ({
                                                        ...prev,
                                                        detailedSummary: { ...prev.detailedSummary!, actionItemsTitle: val }
                                                    }));
                                                    window.electronAPI?.updateMeetingSummary(meeting.id, { actionItemsTitle: val });
                                                }}
                                                tagName="h2"
                                                className="text-lg font-semibold text-text-primary -ml-2 px-2 py-1 rounded-sm transition-colors"
                                                multiline={false}
                                            />
                                        </div>
                                        <ul className="space-y-3">
                                            {meeting.detailedSummary.actionItems.map((item, i) => (
                                                <li key={actionItemKeys[i] ?? i} className="flex items-start gap-3 group">
                                                    <div className="mt-2 w-1.5 h-1.5 rounded-full bg-text-secondary group-hover:bg-accent-primary transition-colors shrink-0" />
                                                    <div className="flex-1">
                                                        <EditableTextBlock
                                                            initialValue={item}
                                                            onSave={(val) => handleActionItemSave(i, val)}
                                                            tagName="p"
                                                            className="text-sm text-text-secondary leading-relaxed -ml-2 px-2 rounded-sm transition-colors"
                                                            placeholder={t("Type an action item...")}
                                                            onEnter={() => {
                                                                const newItems = [...(meeting.detailedSummary?.actionItems || [])];
                                                                newItems.splice(i + 1, 0, "");
                                                                setActionItemKeys(prev => {
                                                                    const next = [...prev];
                                                                    next.splice(i + 1, 0, genMessageId());
                                                                    return next;
                                                                });
                                                                setMeeting(prev => ({
                                                                    ...prev,
                                                                    detailedSummary: { ...prev.detailedSummary!, actionItems: newItems }
                                                                }));
                                                            }}
                                                        />
                                                    </div>
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                )}

                                {/* Key Points - Only show if there are items */}
                                {!isV3Summary && meeting.detailedSummary?.keyPoints && meeting.detailedSummary.keyPoints.length > 0 && (
                                    <section>
                                        <div className="flex items-center justify-between mb-4">
                                            <EditableTextBlock
                                                initialValue={meeting.detailedSummary?.keyPointsTitle || t('Key Points')}
                                                onSave={(val) => {
                                                    setMeeting(prev => ({
                                                        ...prev,
                                                        detailedSummary: { ...prev.detailedSummary!, keyPointsTitle: val }
                                                    }));
                                                    window.electronAPI?.updateMeetingSummary(meeting.id, { keyPointsTitle: val });
                                                }}
                                                tagName="h2"
                                                className="text-lg font-semibold text-text-primary -ml-2 px-2 py-1 rounded-sm transition-colors"
                                                multiline={false}
                                            />
                                        </div>
                                        <ul className="space-y-3">
                                            {meeting.detailedSummary.keyPoints.map((item, i) => (
                                                <li key={keyPointKeys[i] ?? i} className="flex items-start gap-3 group">
                                                    <div className="meetingus-note-dot" />
                                                    <div className="flex-1">
                                                        <EditableTextBlock
                                                            initialValue={item}
                                                            onSave={(val) => handleKeyPointSave(i, val)}
                                                            tagName="p"
                                                            className="text-sm text-text-secondary leading-relaxed -ml-2 px-2 rounded-sm transition-colors"
                                                            placeholder={t("Type a key point...")}
                                                            onEnter={() => {
                                                                const newItems = [...(meeting.detailedSummary?.keyPoints || [])];
                                                                newItems.splice(i + 1, 0, "");
                                                                setKeyPointKeys(prev => {
                                                                    const next = [...prev];
                                                                    next.splice(i + 1, 0, genMessageId());
                                                                    return next;
                                                                });
                                                                setMeeting(prev => ({
                                                                    ...prev,
                                                                    detailedSummary: { ...prev.detailedSummary!, keyPoints: newItems }
                                                                }));
                                                            }}
                                                        />
                                                    </div>
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                )}

                                {/* Phase 7 — Structured action items (with owner / deadline).
                                    Rendered ONLY when PostCallWorkflow has produced them
                                    (schemaVersion === 2). Falls through silently otherwise so
                                    pre-Phase-7 meetings still look the same. */}
                                {SHOW_NEXT_STEPS && !isV3Summary && meeting.detailedSummary?.actionItemsStructured && meeting.detailedSummary.actionItemsStructured.length > 0 && (
                                    <section className="mb-8">
                                        <h2 className="text-lg font-semibold text-text-primary mb-4">{t('Next Steps')}</h2>
                                        <ul className="space-y-2">
                                            {meeting.detailedSummary.actionItemsStructured.map(item => (
                                                <li key={item.id} className="flex items-start gap-3 group">
                                                    <div className="meetingus-note-dot" />
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm text-text-secondary leading-relaxed">{item.text}</p>
                                                        {(item.owner || item.deadline) && (
                                                            <p className="text-[11px] text-text-tertiary mt-0.5">
                                                                {item.owner && <span className="font-medium">{item.owner}</span>}
                                                                {item.owner && item.deadline && <span> · </span>}
                                                                {item.deadline && <span>{t('by')} {item.deadline}</span>}
                                                            </p>
                                                        )}
                                                    </div>
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                )}

                                {/* The "Coaching" section was removed on 2026-08-26 (product decision);
                                    generation is switched off at INCLUDE_COACHING_INSIGHTS in
                                    electron/services/post-call/PostCallWorkflow.ts. The
                                    `coachingInsights` type above is kept so already-saved notes
                                    still parse; restore this <section> from git history if the
                                    flag is ever flipped back on. */}

                                {/* Mode-specific sections (when active mode has a notes template) */}
                                {!isV3Summary && meeting.detailedSummary?.sections && meeting.detailedSummary.sections.length > 0 && (
                                    <div className="space-y-8">
                                        {meeting.detailedSummary.sections.map((section, si) => (
                                            section.bullets.length > 0 && (
                                                <section key={`${section.title}-${si}`}>
                                                    <div className="flex items-center justify-between mb-4">
                                                        <h2 className="text-lg font-semibold text-text-primary">{section.title}</h2>
                                                    </div>
                                                    <ul className="space-y-3">
                                                        {section.bullets.map((bullet, bi) => (
                                                            <li key={bi} className="flex items-start gap-3 group">
                                                                <div className="mt-2 w-1.5 h-1.5 rounded-full bg-text-secondary shrink-0" />
                                                                <p className="text-sm text-text-secondary leading-relaxed">{bullet}</p>
                                                            </li>
                                                        ))}
                                                    </ul>
                                                </section>
                                            )
                                        ))}
                                    </div>
                                )}

                            </motion.div>
                        ) : (
                            <div className="meetingus-meeting-empty">
                                <FileText size={22} aria-hidden="true" />
                                <p>{t('No summary available.')}</p>
                            </div>
                        )}
                        </AnimatePresence>
                        </div>
                        )}

                        {/* Your notes: exactly what the user typed in the notes window during
                            the meeting, read-only. Copy (in the tab row) copies it as typed. */}
                        {activeTab === 'yours' && (
                            <section>
                                {hasUserNotes ? (
                                    // The notepad writes markdown (2026-10-20): headings, lists, checkboxes, bold.
                                    <div className="notes-editor notes-editor-read text-text-primary break-words select-text cursor-text">
                                        <ReactMarkdown remarkPlugins={[remarkGfm]} components={NOTES_MD_COMPONENTS}>{readableNotesMarkdown(meeting.userNotes || '')}</ReactMarkdown>
                                    </div>
                                ) : (
                                    <p className="text-text-tertiary">{t('No notes were typed in this meeting.')}</p>
                                )}
                            </section>
                        )}

                        {activeTab === 'transcript' && (
                            // No fade of its own: the tab swap (.mn-tab-in) brings it in.
                            <section>
                                {/* Speaker rename row: distinct speakers + inline rename (Phase 9). */}
                                {(() => {
                                    const speakers = Array.from(new Set((meeting.transcript || [])
                                        .filter(e => !['system', 'ai', 'assistant', 'model'].includes((e.speaker || '').toLowerCase()))
                                        .map(e => e.speaker)));
                                    if (speakers.length === 0) return null;
                                    const speakerIdOf = (sp: string) => (sp || '').toLowerCase().replace(/^(user|me)$/, 'me').replace(/^(interviewer|them|other|system|assistant)$/, 'speaker_1').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'unknown';
                                    const rawOf = new Map<string, string>();
                                    for (const sp of speakers) { const sid = speakerIdOf(sp); if (!rawOf.has(sid)) rawOf.set(sid, sp); }
                                    const labelsNow = meeting.detailedSummary?.speakerLabels;
                                    // Ids saved under the same name are one person (a voice joined after a Resume).
                                    const chips = speakerChips([...rawOf.keys()], labelsNow);
                                    const chipOf = (sid: string): SpeakerChip => chips.find(c => c.ids.includes(sid)) ?? { id: sid, ids: [sid] };
                                    const nameOf = (sid: string) => resolveSpeakerName(rawOf.get(sid) ?? sid);
                                    const join = (chip: SpeakerChip, target: string) => {
                                        setEditingSpeaker(null);
                                        void saveSpeakerLabels(joinSpeakers(labelsNow, chip, chipOf(target), nameOf(target)));
                                    };
                                    // Leaving the field (Save, Cancel, Enter, Esc) hands its on-screen
                                    // width to the chip that replaces it, so the pill eases back down
                                    // rather than snapping. offsetWidth, not a rect: layout width,
                                    // unaffected by the press scale a button may be holding.
                                    const endSpeakerEdit = (id: string, save: boolean, from: Element) => {
                                        const field = from.closest<HTMLElement>('[data-speaker-editor]');
                                        if (field) setChipMorph({ id, from: field.offsetWidth });
                                        if (save) handleSaveSpeakerLabel(chipOf(id), speakerDraft);
                                        else setEditingSpeaker(null);
                                    };
                                    return (
                                        <div className="mb-5 flex flex-wrap items-center gap-2">
                                            <span className="mr-0.5 text-xs font-medium text-text-tertiary">{t('Speakers')}</span>
                                            {/* Chip ⇄ rename field is ONE pill morphing: the arriving element
                                                starts at the leaving one's width and look (.mn-chip-morph-in /
                                                -out, index.css) and eases to its own, and the chips after it are
                                                pushed along by that width in normal flow. It used to swap in a
                                                single frame to a pill about four times the chip's width. */}
                                            {chips.map((chip) => {
                                                const id = chip.id;
                                                const display = nameOf(id);
                                                // After a Resume: who from the first part this voice may be.
                                                const offers = mergeOffers(chip, meeting.detailedSummary?.speakerMerges, labelsNow);
                                                const morphFrom = chipMorph?.id === id ? chipMorph.from : null;
                                                const morphStyle = morphFrom != null ? { '--mn-chip-from-w': `${morphFrom}px` } as React.CSSProperties : undefined;
                                                if (editingSpeaker === id) {
                                                    return (
                                                        <span
                                                            key={`${id}:edit`}
                                                            data-speaker-editor=""
                                                            style={morphStyle}
                                                            // pl-2.5 and the field's font-medium match the chip, so the
                                                            // name stays exactly where it was as the chip becomes the field.
                                                            // A soft accent tint and no border (Evin picked it from four
                                                            // mocks over the near-black fill + accent ring it had); the
                                                            // transparent border keeps the chip's exact box.
                                                            className={`inline-flex items-center gap-1 h-7 pl-2.5 pr-1 rounded-full bg-accent-subtle border border-transparent${morphFrom != null ? ' mn-chip-morph-in' : ''}`}
                                                        >
                                                            <SpeakerNameInput
                                                                value={speakerDraft}
                                                                placeholder={display}
                                                                onChange={setSpeakerDraft}
                                                                onKeyDown={e => {
                                                                    if (e.key === 'Enter') endSpeakerEdit(id, true, e.currentTarget);
                                                                    if (e.key === 'Escape') endSpeakerEdit(id, false, e.currentTarget);
                                                                }}
                                                            />
                                                            <span className="mn-chip-editor-actions inline-flex items-center gap-1">
                                                                <MeetingButton
                                                                    type="button"
                                                                    variant="icon"
                                                                    size="sm"
                                                                    preventFocusOnPress
                                                                    onMouseDown={e => e.preventDefault()}
                                                                    onClick={e => endSpeakerEdit(id, true, e.currentTarget)}
                                                                    title={t("Save")}
                                                                >
                                                                    <Check className="w-3 h-3" strokeWidth={2.5} />
                                                                </MeetingButton>
                                                                <MeetingButton
                                                                    type="button"
                                                                    variant="icon"
                                                                    size="sm"
                                                                    preventFocusOnPress
                                                                    onMouseDown={e => e.preventDefault()}
                                                                    onClick={e => endSpeakerEdit(id, false, e.currentTarget)}
                                                                    title={t("Cancel")}
                                                                >
                                                                    <X className="w-3 h-3" strokeWidth={2.5} />
                                                                </MeetingButton>
                                                            </span>
                                                            {offers.length > 0 && (
                                                                <span className="inline-flex items-center gap-1 pl-1 border-l border-border-subtle">
                                                                    {offers.map(c => (
                                                                        <MeetingButton
                                                                            key={c}
                                                                            type="button"
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            preventFocusOnPress
                                                                            onMouseDown={e => e.preventDefault()}
                                                                            onClick={() => join(chip, c)}
                                                                            aria-label={nameOf(c)}
                                                                            title={`${t('Same person as')} ${nameOf(c)}`}
                                                                        >
                                                                            {nameOf(c)}
                                                                        </MeetingButton>
                                                                    ))}
                                                                </span>
                                                            )}
                                                        </span>
                                                    );
                                                }
                                                return (
                                                    <React.Fragment key={id}>
                                                    <MeetingButton
                                                        type="button"
                                                        size="sm"
                                                        onClick={e => {
                                                            if (e.currentTarget instanceof HTMLButtonElement) {
                                                                setChipMorph({ id, from: e.currentTarget.offsetWidth });
                                                            }
                                                            setEditingSpeaker(id);
                                                            // A voice still unnamed starts from the name proposed after the meeting, if any.
                                                            const saved = meeting.detailedSummary?.speakerLabels?.[id];
                                                            const proposed = saved ? undefined : meeting.detailedSummary?.speakerSuggestions?.find(sg => sg.id === id && !sg.applied)?.name;
                                                            setSpeakerDraft(proposed || display);
                                                        }}
                                                        style={morphStyle}
                                                        className={morphFrom != null ? 'mn-chip mn-chip-morph-out' : 'mn-chip'}
                                                        aria-label={display}
                                                        title={t("Rename speaker")}
                                                    >
                                                        <span className="text-[11px] font-medium">{display}</span>
                                                        {/* No room at rest; the chip grows to fit it on hover (.mn-chip-pencil). */}
                                                        <span className="mn-chip-pencil" aria-hidden="true">
                                                            <Pencil className="w-2.5 h-2.5 text-text-tertiary" strokeWidth={2} />
                                                        </span>
                                                    </MeetingButton>
                                                    {offers.length > 0 && (
                                                        // One person from the first part: one click joins them. Several: the
                                                        // rename field opens with each of them to pick from.
                                                        <MeetingButton
                                                            type="button"
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={e => {
                                                                if (offers.length === 1) { join(chip, offers[0]); return; }
                                                                const chipEl = e.currentTarget.previousElementSibling as HTMLElement | null;
                                                                if (chipEl) setChipMorph({ id, from: chipEl.offsetWidth });
                                                                setEditingSpeaker(id);
                                                                setSpeakerDraft(display);
                                                            }}
                                                            aria-label={offers.length === 1 ? `${t('Same as')} ${nameOf(offers[0])}?` : t('Same as…?')}
                                                            title={t('The same person as someone before the Resume')}
                                                        >
                                                            {offers.length === 1 ? `${t('Same as')} ${nameOf(offers[0])}?` : t('Same as…?')}
                                                        </MeetingButton>
                                                    )}
                                                    </React.Fragment>
                                                );
                                            })}
                                        </div>
                                    );
                                })()}
                                <div ref={transcriptListRef} className="space-y-6">
                                    {(() => {
                                        const filteredTranscript = (meeting.transcript?.filter(entry => {
                                            const isHidden = ['system', 'ai', 'assistant', 'model'].includes(entry.speaker?.toLowerCase());
                                            return !isHidden;
                                        }) || [])
                                            // A line the call attributed to one of the other side's voices
                                            // shows (and renames) as that person, and turns break between people.
                                            .map(entry => entry.speakerId ? { ...entry, speaker: entry.speakerId } : entry);

                                        if (filteredTranscript.length === 0) {
                                            return <p className="text-text-tertiary">{t('No transcript available.')}</p>;
                                        }

                                        // Find the segment index closest to a pending evidence timestamp.
                                        const scrollIndex = pendingScrollTs == null ? -1 : filteredTranscript.reduce((best, e, idx) => {
                                            const d = Math.abs((e.timestamp || 0) - pendingScrollTs);
                                            return d < best.d ? { d, idx } : best;
                                        }, { d: Infinity, idx: -1 }).idx;

                                        // One row per TURN, not per saved line: speech-to-text saves a line
                                        // every few seconds, so a sentence arrived as several rows, each
                                        // repeating the name and time (groupTranscriptTurns). Copy full
                                        // transcript still copies every line with its own time.
                                        const turns = groupTranscriptTurns(filteredTranscript);
                                        // The matched line's turn is marked by .mn-ts-row's layer (index.css),
                                        // and scrolled to by the evidence-jump effect, which finds it by
                                        // data-jump-target.
                                        const jumpTurn = scrollIndex < 0 ? -1 : turns.findIndex(turn => scrollIndex >= turn.first && scrollIndex <= turn.last);
                                        return turns.map((turn, k) => (
                                            <div
                                                key={turn.first}
                                                className="group mn-ts-row"
                                                data-highlight={k === jumpTurn ? 'true' : undefined}
                                                data-jump-target={k === jumpTurn ? '' : undefined}
                                            >
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="text-xs font-semibold text-text-secondary">
                                                        {resolveSpeakerName(turn.speaker)}
                                                    </span>
                                                    <span className="text-xs text-text-tertiary font-mono">{turn.timestamp ? formatTime(turn.timestamp) : '0:00'}</span>
                                                </div>
                                                <p className="text-text-secondary text-[15px] leading-relaxed transition-colors select-text cursor-text">{turn.text}</p>
                                            </div>
                                        ));
                                    })()}
                                </div>
                            </section>
                        )}

                                            </Tabs.Panel>
                </div>
            </main>

            {/* Usage tab: a screenshot preview, full size. */}

            {/* Chat Overlay */}

            {/* Follow-up email, opened from the header button: a compose sheet in the
                notes page's language, on the toasters' card size (SupportToaster,
                UpdateModal, BrowserExtensionToaster: 600 wide, 440 tall, radius 20,
                40px side insets). A sheet of paper lifted off the page (white on the
                grey page, a step lighter in dark), so it never reads as more page; a
                plain title and a round close; To and Subject
                as an envelope between edge-to-edge hairlines; the message, which
                scrolls inside the fixed height; then one toolbar: the tone and two icon tools on the left,
                and the send on the right, Gmail with a ^ for the other mail apps. A Radix portal inside the window (as ConfirmDialog and
                ShareMenu's dialogs), so it stays under the window's content protection;
                .mn-followup carries the motion variables, since the portal sits outside
                .mn-root, and .mn-fu-sheet is the sheet's own motion (index.css). Edits
                save on blur and when the sheet closes. Escape first closes the tone
                menu, then the sheet. */}

            {/* Regenerating over hand-edited notes: the in-app confirm, never window.confirm. */}
            <ConfirmDialog
                open={pendingRegenerate !== null}
                onOpenChange={(open) => { if (!open) setPendingRegenerate(null); }}
                title={t('Regenerate these notes?')}
                description={t('Regenerating replaces the edits you made to these notes. Your current version stays in its tab.')}
                confirmLabel={t('Regenerate')}
                destructive={false}
                onConfirm={() => {
                    const pending = pendingRegenerate;
                    setPendingRegenerate(null);
                    if (pending) void handleRegenerate(pending.target, true);
                }}
            />
        </Tabs>
    );
};

export default MeetingDetails;
