import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useLanguage, useT } from '../../i18n';
import type { VisionModelState } from '../../types/electron';
import { visionStatesShown, visionNotesKept } from './visionLine';
import {
    Plus, Trash2, Edit2, AlertCircle, Save, ChevronDown, Check, RefreshCw, ExternalLink,
    Loader2, LogOut, Cloud, Server, Eye, MessageSquare, Image, ImageOff, FileText, User,
    Boxes, ClipboardList, KeyRound,
} from 'lucide-react';
import {
    CODEX_CLI_MODEL, cloudModelRows, codexCliSelectorId, codexModelOptions,
    type CodexModelCatalogResult, isModelAllowed, isOptInModelProvider,
    gatewayModelLabel, ninerouterThinkingOptions,
    STANDARD_CLOUD_MODELS, prettifyModelId,
} from '../../utils/modelUtils';
import { validateCurl } from '../../lib/curl-validator';
import { ProviderCard } from './ProviderCard';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import {
    AI_PROVIDER_BRANDS,
    AI_PROVIDER_MARKS,
    AI_PROVIDER_MARK_IMAGES,
    WHITE_ON_TRANSPARENT_MARKS,
} from '../ui/aiProviderMarks';
import { isKnownFastModel } from '../../lib/fastModelHint.mjs';
import {
    compareCredentialStores,
    credentialStoreName,
    describeResolveFailure,
    formatSavedAt,
} from '../../lib/credentialStoresConflict.mjs';
import {
    Card, MeetingButton, MeetingCheckbox, MeetingInput, MeetingSelect,
    MeetingSwitch, MeetingTextArea, Tabs,
} from '@meetingus/ui';

/* ── Shared provider UI (HeroUI only) ─────────────────────────────────────── */

export const ProviderMark: React.FC<{ provider: string; name?: string; className?: string }> = ({
    provider, name, className,
}) => {
    const key = (provider || '').toLowerCase();
    const markup = AI_PROVIDER_MARKS[key];
    const imageSrc = AI_PROVIDER_MARK_IMAGES[key];
    const brand = AI_PROVIDER_BRANDS[key];
    const sizeClass = className ?? 'h-7 w-7';
    const base = `${sizeClass} inline-grid shrink-0 place-items-center rounded-md border border-border-subtle bg-bg-component text-text-secondary [&>svg]:h-4 [&>svg]:w-4`;

    if (markup) {
        return (
            <span
                className={base}
                aria-hidden="true"
                title={name || provider}
                dangerouslySetInnerHTML={{ __html: markup }}
            />
        );
    }
    if (imageSrc) {
        return (
            <span className={base} aria-hidden="true" title={name || provider}>
                <img
                    src={imageSrc}
                    alt=""
                    width={16}
                    height={16}
                    className={`object-contain ${WHITE_ON_TRANSPARENT_MARKS.has(key) ? 'brand-mark-raster' : ''}`}
                />
            </span>
        );
    }
    const mono = (brand?.mono ?? name ?? provider ?? 'AI').slice(0, 2).toUpperCase();
    return <span className={base} aria-hidden="true" title={name || provider}>{mono}</span>;
};

type VisionSetting = VisionModelState['setting'];

/** Per-model image-capability answers. Main owns the truth; this keeps them fresh. */
export function useVisionStates(ids: readonly string[], active: boolean) {
    const [states, setStates] = useState<Record<string, VisionModelState | null>>({});
    const [inconclusive, setInconclusive] = useState<ReadonlySet<string>>(() => new Set());
    const note = useCallback((id: string, on: boolean) => {
        setInconclusive((prev) => {
            if (prev.has(id) === on) return prev;
            const next = new Set(prev);
            if (on) next.add(id); else next.delete(id);
            return next;
        });
    }, []);
    const key = ids.join('\n');
    const seq = useRef(0);
    const refresh = useCallback(async () => {
        const mine = ++seq.current;
        try {
            const result = await window.electronAPI?.getVisionModelStates?.(key ? key.split('\n') : []);
            if (mine === seq.current && result?.states) {
                const fresh = result.states;
                setStates(fresh);
                setInconclusive((prev) => visionNotesKept(prev, fresh));
            }
        } catch { /* the rows simply show no control */ }
    }, [key]);
    useEffect(() => {
        if (!active || !key) return;
        void refresh();
        const off = window.electronAPI?.onVisionCapabilityChanged?.(() => { void refresh(); });
        return () => { off?.(); };
    }, [active, key, refresh]);

    const set = useCallback(async (id: string, setting: VisionSetting) => {
        note(id, false);
        setStates((prev) => (prev[id] ? { ...prev, [id]: { ...prev[id]!, setting } } : prev));
        try {
            const result = await window.electronAPI?.setVisionSetting?.(id, setting);
            if (result?.state) setStates((prev) => ({ ...prev, [id]: result.state }));
            else void refresh();
        } catch { void refresh(); }
    }, [refresh, note]);

    const retest = useCallback(async (id: string) => {
        note(id, false);
        setStates((prev) => (prev[id] ? { ...prev, [id]: { ...prev[id]!, checking: true } } : prev));
        try {
            const result = await window.electronAPI?.retestVision?.(id);
            if (result?.state) {
                setStates((prev) => ({ ...prev, [id]: result.state }));
                note(id, result.state.inconclusive === true);
            } else void refresh();
        } catch { void refresh(); }
    }, [refresh, note]);

    const shown = useMemo(() => visionStatesShown(states, inconclusive), [states, inconclusive]);
    return { states: shown, set, retest };
}

const visionLabel = (state: VisionModelState, t: (text: string) => string): string => (
    state.reads === 'yes' ? t('Reads images')
        : state.reads === 'no' ? t('Does not read images')
            : t('Not known whether it reads images')
);

const VisionDetail: React.FC<{
    state: VisionModelState;
    onSet: (setting: VisionSetting) => void;
    onRetest: () => void;
}> = ({ state, onSet, onRetest }) => {
    const t = useT();
    return (
        <div className="flex flex-wrap items-center gap-2 py-1.5 pl-8 text-xs text-text-secondary">
            <span>{t('Images')}</span>
            <MeetingSelect
                ariaLabel={t('Images')}
                value={state.setting}
                onChange={(value) => onSet(value as VisionSetting)}
                options={[
                    { id: 'auto', label: t('Auto') },
                    { id: 'on', label: t('On') },
                    { id: 'off', label: t('Off') },
                ]}
                className="w-24"
            />
            {state.testable && state.setting === 'auto' && (
                <MeetingButton
                    variant="secondary"
                    size="sm"
                    isDisabled={state.checking}
                    onPress={onRetest}
                >
                    {state.checking
                        ? <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                        : t(state.auto.source === 'test' ? 'Test again' : 'Test')}
                </MeetingButton>
            )}
        </div>
    );
};

const VisionButton: React.FC<{
    state: VisionModelState;
    open: boolean;
    onToggle: () => void;
}> = ({ state, open, onToggle }) => {
    const t = useT();
    const label = visionLabel(state, t);
    return (
        <MeetingButton
            variant="ghost"
            size="sm"
            isIconOnly
            ariaLabel={label}
            title={label}
            aria-expanded={open}
            onPress={onToggle}
            className="h-7 w-7 shrink-0"
        >
            {state.checking
                ? <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                : state.reads === 'no'
                    ? <ImageOff size={13} aria-hidden="true" />
                    : <Image size={13} aria-hidden="true" />}
        </MeetingButton>
    );
};

/* ── Cloud provider catalogue ─────────────────────────────────────────────── */

export const CLOUD_PROVIDERS = [
    { id: 'gemini' as const, name: 'Gemini', placeholder: 'AIzaSy...', url: 'https://aistudio.google.com/app/apikey' },
    { id: 'groq' as const, name: 'Groq', placeholder: 'gsk_...', url: 'https://console.groq.com/keys' },
    { id: 'openai' as const, name: 'OpenAI', placeholder: 'sk-...', url: 'https://platform.openai.com/api-keys' },
    { id: 'claude' as const, name: 'Claude', placeholder: 'sk-ant-...', url: 'https://console.anthropic.com/settings/keys' },
    { id: 'deepseek' as const, name: 'DeepSeek', placeholder: 'sk-...', url: 'https://platform.deepseek.com/api_keys' },
    { id: 'minimax' as const, name: 'MiniMax', placeholder: 'sk-...', url: 'https://platform.minimax.io/' },
    { id: 'vercel' as const, name: 'Vercel AI Gateway', placeholder: 'vck_...', url: 'https://vercel.com/dashboard/ai-gateway' },
    { id: 'nvidia_nim' as const, name: 'Nvidia Nim', placeholder: 'nvapi-...', url: 'https://build.nvidia.com' },
    { id: 'openrouter' as const, name: 'OpenRouter', placeholder: 'sk-or-v1-...', url: 'https://openrouter.ai/keys' },
    { id: 'opencode' as const, name: 'OpenCode', placeholder: 'oc_sk_...', url: 'https://opencode.ai/console' },
];
export type CloudProviderId = (typeof CLOUD_PROVIDERS)[number]['id'];

export interface ModelEntry {
    id: string;
    label: string;
    description?: string;
}

interface ModelListProps {
    models: ModelEntry[];
    /** Allow-list. Empty means all — except for opt-in providers, where empty means none. */
    enabled: string[];
    onToggle: (modelId: string) => void;
    onReset: () => void;
    defaultId?: string;
    onSetDefault?: (modelId: string) => void;
    staleIds?: string[];
    optIn?: boolean;
    onBulkToggle?: (ids: string[], enable: boolean) => void;
    error?: string | null;
    onRefresh?: () => void;
    refreshing?: boolean;
    catalogIsComplete?: boolean;
    onFirstOpen?: () => void;
    pickOnly?: boolean;
    visionControl?: boolean;
    visionId?: (modelId: string) => string;
    lastFetchedAt?: number;
}

const MODEL_FILTER_THRESHOLD = 12;

/** Model allow-list built from HeroUI Checkbox, Button, Input and Select. */
export const ModelList: React.FC<ModelListProps> = ({
    models, enabled, onToggle, onReset, defaultId, onSetDefault, staleIds = [], error,
    onRefresh, refreshing, onFirstOpen, optIn = false, onBulkToggle,
    pickOnly = false, visionControl = false, visionId,
}) => {
    const t = useT();
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [visionOpenId, setVisionOpenId] = useState<string | null>(null);
    const firstOpen = useRef(false);
    const visionIds = useMemo(
        () => (visionControl ? models.map((m) => (visionId ? visionId(m.id) : m.id)) : []),
        [visionControl, models, visionId],
    );
    const vision = useVisionStates(visionIds, visionControl && open);

    const isOn = (id: string) => (
        pickOnly ? id === defaultId
            : optIn ? enabled.includes(id)
                : (enabled.length === 0 || enabled.includes(id))
    );
    const enabledCount = (!optIn && enabled.length === 0) ? models.length : enabled.length;
    const showFilterBar = models.length > MODEL_FILTER_THRESHOLD;
    const visible = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return models;
        return models.filter((m) => m.id.toLowerCase().includes(q) || m.label.toLowerCase().includes(q));
    }, [models, query]);
    const soleEnabled = (!optIn && enabled.length === 1) ? enabled[0] : null;
    const defaultLabel = defaultId ? (models.find((m) => m.id === defaultId)?.label ?? defaultId) : '';

    const toggleOpen = () => {
        const next = !open;
        setOpen(next);
        if (!next) setQuery('');
        if (next && !firstOpen.current) {
            firstOpen.current = true;
            onFirstOpen?.();
        }
    };

    return (
        <div className="min-w-0">
            <MeetingButton
                variant="secondary"
                size="sm"
                className="w-full justify-between"
                aria-expanded={open}
                onPress={toggleOpen}
            >
                <span className="flex min-w-0 items-center gap-2">
                    <span className="font-medium">{t('Models')}</span>
                    {error ? (
                        <span className="text-red-400">{t('Not saved')}</span>
                    ) : (
                        <span className="truncate text-xs text-text-tertiary">
                            {pickOnly
                                ? models.length
                                : enabled.length === 0
                                    ? (optIn ? t('None selected') : `${t('All')} ${models.length}`)
                                    : `${enabledCount} ${t('of')} ${models.length}`}
                        </span>
                    )}
                    {defaultLabel && (
                        <span className="truncate text-xs text-text-secondary">
                            <span className="text-text-tertiary">{t('Default')}</span> {defaultLabel}
                        </span>
                    )}
                </span>
                <ChevronDown
                    size={14}
                    aria-hidden="true"
                    className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
                />
            </MeetingButton>

            {open && (
                <div className="mt-2 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                        {showFilterBar && (
                            <MeetingInput
                                type="search"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                aria-label={t('Filter models')}
                                placeholder={t('Filter models')}
                                className="min-w-40 flex-1"
                            />
                        )}
                        {onBulkToggle && visible.length > 0 && (
                            <>
                                <MeetingButton variant="ghost" size="sm" onPress={() => onBulkToggle(visible.map((m) => m.id), true)}>
                                    {t('Select all')}
                                </MeetingButton>
                                {enabledCount > 0 && (
                                    <MeetingButton variant="ghost" size="sm" onPress={() => onBulkToggle(visible.map((m) => m.id), false)}>
                                        {t('Deselect all')}
                                    </MeetingButton>
                                )}
                            </>
                        )}
                        {!pickOnly && !optIn && enabled.length > 0 && (
                            <MeetingButton variant="ghost" size="sm" onPress={onReset}>
                                {t('Reset')}
                            </MeetingButton>
                        )}
                        {onRefresh && (
                            <MeetingButton
                                variant="ghost"
                                size="sm"
                                className="ml-auto"
                                isDisabled={refreshing}
                                onPress={onRefresh}
                            >
                                {refreshing
                                    ? <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                                    : <RefreshCw size={12} aria-hidden="true" />}
                                {t('Refresh')}
                            </MeetingButton>
                        )}
                    </div>

                    <div className="max-h-72 overflow-y-auto custom-scrollbar rounded-lg bg-bg-primary/40 p-1">
                        {visible.length === 0 ? (
                            <p className="px-2 py-3 text-center text-xs text-text-secondary">
                                {t('No models match that filter.')}
                            </p>
                        ) : visible.map((m) => {
                            const on = isOn(m.id);
                            const inert = soleEnabled === m.id;
                            const isDefault = defaultId === m.id;
                            const pickerId = visionId ? visionId(m.id) : m.id;
                            const state = visionControl ? vision.states[pickerId] : null;
                            return (
                                <React.Fragment key={m.id}>
                                    <div className="flex items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-bg-component">
                                        <div className="min-w-0 flex-1">
                                            <MeetingCheckbox
                                                isSelected={on}
                                                isDisabled={inert}
                                                onChange={() => {
                                                    if (inert) return;
                                                    if (pickOnly) {
                                                        if (m.id !== defaultId) onSetDefault?.(m.id);
                                                        return;
                                                    }
                                                    onToggle(m.id);
                                                }}
                                            >
                                                <span className="block truncate text-sm text-text-primary">{m.label}</span>
                                                {m.description && (
                                                    <span className="block truncate text-xs text-text-tertiary">{m.description}</span>
                                                )}
                                            </MeetingCheckbox>
                                        </div>
                                        {staleIds.includes(m.id) && (
                                            <span className="shrink-0 text-xs text-amber-400">{t('Not offered')}</span>
                                        )}
                                        {state && (
                                            <VisionButton
                                                state={state}
                                                open={visionOpenId === m.id}
                                                onToggle={() => setVisionOpenId((cur) => (cur === m.id ? null : m.id))}
                                            />
                                        )}
                                        {isDefault ? (
                                            <span className="shrink-0 text-xs text-text-tertiary">{t('Default')}</span>
                                        ) : onSetDefault ? (
                                            <MeetingButton
                                                variant="ghost"
                                                size="sm"
                                                className="shrink-0"
                                                onPress={() => onSetDefault(m.id)}
                                            >
                                                {t('Set default')}
                                            </MeetingButton>
                                        ) : null}
                                    </div>
                                    {state && visionOpenId === m.id && (
                                        <VisionDetail
                                            state={state}
                                            onSet={(setting) => { void vision.set(pickerId, setting); }}
                                            onRetest={() => { void vision.retest(pickerId); }}
                                        />
                                    )}
                                </React.Fragment>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
};

/* ── Provider groups and settings constants ───────────────────────────────── */

type PendingConfirm =
    | { kind: 'litellm' }
    | { kind: 'ninerouter' }
    | { kind: 'providerKey'; provider: string; setter: (val: string) => void }
    | { kind: 'customProvider'; id: string };

const SCOPE_ROWS = [
    { key: 'transcript' as const, labelKey: 'Transcripts', Icon: MessageSquare },
    { key: 'screenshots' as const, labelKey: 'Screenshots', Icon: Image },
    { key: 'reference_files' as const, labelKey: 'Reference files', Icon: FileText },
    { key: 'profile_history' as const, labelKey: 'Profile history', Icon: User },
    { key: 'embeddings' as const, labelKey: 'Cloud embeddings', Icon: Boxes },
    { key: 'post_call_summary' as const, labelKey: 'Post-call summaries', Icon: ClipboardList },
];

const PROVIDER_TABS = [
    { id: 'cloud' as const, label: 'Cloud Providers', Icon: Cloud },
    { id: 'gateways' as const, label: 'Local & Gateways', Icon: Server },
    { id: 'vision' as const, label: 'Privacy', Icon: Eye },
];
type ProviderTabId = (typeof PROVIDER_TABS)[number]['id'];

const CODEX_SERVICE_TIERS = ['default', 'fast', 'flex'] as const;
const CODEX_MODEL_REASONING_EFFORTS = ['none', 'low', 'medium', 'high', 'xhigh'] as const;
const CODEX_MODEL_REASONING_SETS: ReadonlyArray<readonly [string, readonly string[]]> = [
    ['gpt-5-2025-08-07', ['low', 'medium', 'high']],
    ['gpt-5-mini', ['low', 'medium', 'high']],
    ['gpt-5-nano', ['low', 'medium', 'high']],
    ['gpt-5', ['low', 'medium', 'high']],
    ['gpt-5.1', ['none', 'low', 'medium', 'high']],
    ['gpt-5.2', ['none', 'low', 'medium', 'high', 'xhigh']],
    ['gpt-5.4', ['none', 'low', 'medium', 'high', 'xhigh']],
    ['gpt-5.5', ['none', 'low', 'medium', 'high', 'xhigh']],
    ['gpt-5.6', ['low', 'medium', 'high', 'xhigh']],
    ['gpt-6', ['low', 'medium', 'high', 'xhigh']],
    ['gpt-5.5-codex', ['low', 'medium', 'high', 'xhigh']],
    ['gpt-5.4-codex', ['low', 'medium', 'high', 'xhigh']],
    ['gpt-5.3-codex-spark', ['low', 'medium', 'high']],
    ['gpt-5.3-codex', ['low', 'medium', 'high']],
    ['gpt-5.2-codex', ['low', 'medium', 'high', 'xhigh']],
    ['gpt-5.1-codex', ['low', 'medium', 'high']],
    ['gpt-5-codex', ['low', 'medium', 'high']],
];

function getValidCodexReasoningEfforts(modelId: string): readonly string[] {
    const id = (modelId || '').toLowerCase();
    let best: readonly [string, readonly string[]] | null = null;
    for (const entry of CODEX_MODEL_REASONING_SETS) {
        if (id.includes(entry[0]) && (!best || entry[0].length > best[0].length)) best = entry;
    }
    return best ? best[1] : ['low', 'medium', 'high'];
}

const LITELLM_MAX_TOKENS_OPTIONS: { id: string; name: string }[] = [
    { id: '', name: 'Auto' },
    { id: '4096', name: '4K' },
    { id: '8192', name: '8K' },
    { id: '16384', name: '16K' },
    { id: '32768', name: '32K' },
    { id: '65536', name: '64K' },
    { id: '131072', name: '128K' },
    { id: '262144', name: '256K' },
    { id: '524288', name: '512K' },
    { id: '1048576', name: '1M' },
];

interface CustomProvider {
    id: string;
    name: string;
    curlCommand: string;
    responsePath: string;
    multimodal?: boolean;
}

/* ── Ambiguous credential stores notice ───────────────────────────────────── */

type AmbiguousStores = {
    keyring: { keys: { name: string; last4: string }[]; mtimeIso: string | null };
    fallback: { keys: { name: string; last4: string }[]; mtimeIso: string | null };
};
type StoreChoice = 'keyring' | 'fallback' | 'merge';

const keyTail = (last4: string) => (last4 === '····' ? last4 : `····${last4}`);

const AmbiguousStoresCard: React.FC = () => {
    const t = useT();
    const { lang } = useLanguage();
    const [stores, setStores] = useState<AmbiguousStores | null>(null);
    const [busy, setBusy] = useState<StoreChoice | null>(null);
    const [failure, setFailure] = useState<{ choice: StoreChoice; headline: string; detail: string } | null>(null);

    useEffect(() => {
        let cancelled = false;
        const fetch = () => {
            window.electronAPI?.getAmbiguousCredentialStores?.()
                .then((value) => { if (!cancelled) setStores(value); })
                .catch(() => { /* older main → nothing to show */ });
        };
        fetch();
        const unsubscribe = window.electronAPI?.onCredentialsChanged?.(fetch);
        return () => { cancelled = true; unsubscribe?.(); };
    }, []);

    if (!stores) return null;

    const platform = window.electronAPI?.platform ?? '';
    const view = compareCredentialStores(stores, t);

    const resolve = async (choice: StoreChoice) => {
        if (busy) return;
        setBusy(choice);
        setFailure(null);
        try {
            const res = await window.electronAPI?.resolveAmbiguousCredentialStores?.(choice);
            if (res?.ok) {
                setStores(null);
                return;
            }
            const told = describeResolveFailure(res?.error, choice, platform, t);
            if (told.gone) {
                const next = await window.electronAPI?.getAmbiguousCredentialStores?.();
                setStores(next ?? null);
                return;
            }
            if (!told.gone) setFailure({ choice, headline: told.headline ?? '', detail: told.detail ?? '' });
        } catch {
            const told = describeResolveFailure(undefined, choice, platform, t);
            if (!told.gone) setFailure({ choice, headline: told.headline ?? '', detail: told.detail ?? '' });
        } finally {
            setBusy(null);
        }
    };

    const setBlock = (which: 'keyring' | 'fallback') => {
        const other = which === 'keyring' ? 'fallback' : 'keyring';
        const name = credentialStoreName(which, platform, t);
        const mine = view.rows
            .filter((row) => row[which] !== null)
            .sort((a, b) => Number(b.differs) - Number(a.differs));
        const when = formatSavedAt(view[which].savedAt, { locale: lang === 'en' ? undefined : lang });
        return (
            <div className="space-y-2 rounded-lg bg-bg-primary/50 p-3" role="group" aria-label={name}>
                <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-sm font-medium text-text-primary">{name}</p>
                        {when && <p className="text-xs text-text-tertiary">{when}</p>}
                    </div>
                    <MeetingButton
                        variant="secondary"
                        size="sm"
                        isDisabled={busy !== null}
                        onPress={() => { void resolve(which); }}
                    >
                        {busy === which ? t('Applying…') : t('Keep this set')}
                    </MeetingButton>
                </div>
                {mine.length === 0 ? (
                    <p className="text-xs text-text-secondary">{t('No keys could be read from this set.')}</p>
                ) : (
                    <ul className="space-y-1 text-xs text-text-secondary">
                        {mine.map((row) => (
                            <li key={row.name} className="flex items-center gap-2">
                                <span className="text-text-primary">{row.label}</span>
                                <span className="font-mono text-text-tertiary">{keyTail(row[which] as string)}</span>
                                {row.differs && (
                                    <span className="text-amber-400">
                                        {row[other] === null ? t('only here') : t('differs')}
                                    </span>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        );
    };

    return (
        <Card className="gap-4 p-4" data-testid="ambiguous-stores-card">
            <div className="flex items-start gap-3">
                <KeyRound size={16} className="mt-0.5 shrink-0 text-text-secondary" aria-hidden="true" />
                <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-medium text-text-primary">{t('Two saved key sets were found')}</p>
                    <p className="text-xs text-text-secondary">
                        {t('Choose which set to keep. Both stay in use until you choose.')}
                    </p>
                </div>
            </div>
            <div className="space-y-2">
                {setBlock('keyring')}
                {setBlock('fallback')}
                <div className="flex items-center justify-between gap-3 px-1">
                    <p className="text-xs text-text-secondary">
                        {t('Or keep both. Where a key differs, the one in the app backup is used.')}
                    </p>
                    <MeetingButton
                        variant="secondary"
                        size="sm"
                        isDisabled={busy !== null}
                        onPress={() => { void resolve('merge'); }}
                    >
                        {busy === 'merge' ? t('Applying…') : t('Keep both')}
                    </MeetingButton>
                </div>
            </div>
            {failure && (
                <div role="alert" className="flex items-start gap-2 text-xs text-red-400">
                    <AlertCircle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <span>{failure.headline} {failure.detail}</span>
                </div>
            )}
        </Card>
    );
};

export const AmbiguousCredentialStoresCard = AmbiguousStoresCard;

/* ── Embedding-model notice ───────────────────────────────────────────────── */

const LightweightEmbeddingNotice: React.FC<{ onOpenEmbeddings?: () => void }> = ({ onOpenEmbeddings }) => {
    const t = useT();
    const [state, setState] = useState<{
        show: boolean;
        model?: string | null;
        dimensions?: number | null;
        location?: 'on-device' | 'cloud' | 'unknown';
        cloudAllowed: boolean;
    }>({ show: false, cloudAllowed: true });

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const status = await window.electronAPI.getEmbeddingStatus?.();
                if (!cancelled && status?.shouldWarn) {
                    setState({
                        show: true,
                        model: status.active?.model,
                        dimensions: status.active?.dimensions,
                        location: status.active?.location,
                        cloudAllowed: status.scopeAllowsCloud !== false,
                    });
                }
            } catch { /* best-effort notice */ }
        })();
        return () => { cancelled = true; };
    }, []);

    if (!state.show) return null;

    const dismiss = async () => {
        await window.electronAPI.acknowledgeLightweightEmbeddings?.(true);
        setState((prev) => ({ ...prev, show: false }));
    };

    return (
        <Card className="gap-3 p-4">
            <div className="flex items-start gap-3">
                <Boxes size={16} className="mt-0.5 shrink-0 text-text-secondary" aria-hidden="true" />
                <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-medium text-text-primary">{t('Retrieval uses a lightweight model')}</p>
                    <p className="text-xs text-text-secondary">
                        {state.cloudAllowed
                            ? t('A stronger embedding model finds your code and documents more accurately.')
                            : t('A stronger local embedding model finds your code and documents more accurately.')}
                    </p>
                    {state.model && (
                        <p className="font-mono text-xs text-text-tertiary">
                            {state.model}{state.dimensions ? ` (${state.dimensions}-d)` : ''}
                        </p>
                    )}
                </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
                {onOpenEmbeddings && (
                    <MeetingButton variant="secondary" size="sm" onPress={onOpenEmbeddings}>
                        {t('Choose an embedding model')}
                    </MeetingButton>
                )}
                <MeetingButton variant="ghost" size="sm" onPress={() => { void dismiss(); }}>
                    {t('Keep MiniLM')}
                </MeetingButton>
            </div>
        </Card>
    );
};

// Unified Codex sign-in: Meetingus's own (source 'meetingus') or the Codex CLI's
// `codex login`, used read-only (source 'codex-cli').
type CodexSignInStatus = { signedIn: boolean; source?: 'meetingus' | 'codex-cli' | null; cliLogin?: string; email?: string; expiresAt?: number };

const readCodexSignInStatus = async (): Promise<CodexSignInStatus | null> => {
    const status = await window.electronAPI?.codexLoginStatus?.().catch(() => null);
    if (!status?.success) return null;
    return { signedIn: !!status.signedIn, source: status.source ?? null, cliLogin: status.cliLogin, email: status.email, expiresAt: status.expiresAt };
};

const AUTO_FAST_VENDORS = ['groq', 'deepseek', 'gemini', 'openai', 'claude'] as const;

interface AIProvidersSettingsProps {
    aiResponseLanguage: string;
    availableAiLanguages: { code: string; label: string }[];
    onSelectAiLanguage: (code: string) => void;
    onNavigate?: (tab: string) => void;
}

export const AIProvidersSettings: React.FC<AIProvidersSettingsProps> = ({
    aiResponseLanguage,
    availableAiLanguages,
    onSelectAiLanguage,
    onNavigate,
}) => {
    const t = useT();
    // --- Standard Providers ---
    const [apiKey, setApiKey] = useState('');
    const [groqApiKey, setGroqApiKey] = useState('');
    const [openaiApiKey, setOpenaiApiKey] = useState('');
    const [claudeApiKey, setClaudeApiKey] = useState('');
    const [deepseekApiKey, setDeepseekApiKey] = useState('');
    const [minimaxApiKey, setMinimaxApiKey] = useState('');
    const [vercelApiKey, setVercelApiKey] = useState('');
    const [nvidiaNimApiKey, setNvidiaNimApiKey] = useState('');
    const [openrouterApiKey, setOpenrouterApiKey] = useState('');
    // OpenCode — one key, four wire protocols. `opencodeModels` holds the
    // prefixed catalogue ids the saved key can reach; the per-model protocol
    // metadata is persisted main-side where the adapters read it.
    const [opencodeApiKey, setOpencodeApiKey] = useState('');
    const [opencodeModels, setOpencodeModels] = useState<string[]>([]);
    /**
     * The active speech provider, so the remove-key confirmation can warn when
     * the NVIDIA key it is about to delete is ALSO the one speech is using —
     * one nvapi- credential authenticates both.
     */
    const [activeSttProvider, setActiveSttProvider] = useState<string>('none');
    /**
     * Whether embeddings or reranking are currently running on OpenRouter, so the
     * remove-key confirmation can warn BEFORE the click that deleting the key
     * also takes retrieval down with it — the same "say it first, don't let them
     * discover it later" rule the NVIDIA/speech warning follows. One OpenRouter
     * credential backs chat, embeddings and reranking.
     */
    const [openrouterBacksRetrieval, setOpenrouterBacksRetrieval] = useState(false);
    const openrouterBacksRetrievalRef = useRef(false);
    /**
     * Re-reads whether retrieval runs on OpenRouter. A mount-time read alone was
     * NOT enough: saving the key activates OpenRouter reranking asynchronously,
     * so the value read at load went stale the moment a key was saved in this
     * session (reproduced live 2026-09-17 — reranker 'openrouter', dialog copy
     * still generic). Called at load, after an OpenRouter save, and again when
     * the remove dialog opens. A failed read keeps the last known value rather
     * than inventing or dropping a warning.
     */
    const refreshOpenrouterRetrievalCoupling = async (): Promise<boolean> => {
        try {
            const [embedding, reranker]: any[] = await Promise.all([
                window.electronAPI?.getEmbeddingStatus?.().catch(() => null),
                window.electronAPI?.getRerankerStatus?.().catch(() => null),
            ]);
            if (!embedding && !reranker) return openrouterBacksRetrievalRef.current;
            const backs = embedding?.active?.provider === 'openrouter' || reranker?.provider === 'openrouter';
            openrouterBacksRetrievalRef.current = backs;
            setOpenrouterBacksRetrieval(backs);
            return backs;
        } catch {
            return openrouterBacksRetrievalRef.current;
        }
    };


    // Binds the key fields to the CLOUD_PROVIDERS table. The useState calls stay
    // separate (they are read individually elsewhere); this is only the lookup the
    // render map needs, so adding a provider is a table row plus one line here.
    const keyFields: Record<CloudProviderId, [string, (v: string) => void]> = {
        gemini: [apiKey, setApiKey],
        groq: [groqApiKey, setGroqApiKey],
        openai: [openaiApiKey, setOpenaiApiKey],
        claude: [claudeApiKey, setClaudeApiKey],
        deepseek: [deepseekApiKey, setDeepseekApiKey],
        minimax: [minimaxApiKey, setMinimaxApiKey],
        vercel: [vercelApiKey, setVercelApiKey],
        nvidia_nim: [nvidiaNimApiKey, setNvidiaNimApiKey],
        openrouter: [openrouterApiKey, setOpenrouterApiKey],
        opencode: [opencodeApiKey, setOpencodeApiKey],
    };

    // --- LiteLLM proxy (OpenAI-compatible gateway: baseURL + optional virtual key) ---
    const [litellmBaseURL, setLitellmBaseURL] = useState('');
    const [litellmApiKey, setLitellmApiKey] = useState('');
    // Max output tokens for proxied models. '' = Auto: per-model budget from the
    // proxy's /model/info (standard registry value), falling back to 8192.
    const [litellmMaxTokens, setLitellmMaxTokens] = useState('');
    const [litellmModels, setLitellmModels] = useState<string[]>([]);
    const [isRefreshingLitellm, setIsRefreshingLitellm] = useState(false);
    // --- 9Router (self-hosted OpenAI-compatible fallback proxy: baseURL + optional key) ---
    const [ninerouterBaseURL, setNinerouterBaseURL] = useState('');
    const [ninerouterApiKey, setNinerouterApiKey] = useState('');
    const [ninerouterMaxTokens, setNinerouterMaxTokens] = useState('');
    const [ninerouterModels, setNinerouterModels] = useState<string[]>([]);
    const [isRefreshingNinerouter, setIsRefreshingNinerouter] = useState(false);
    // Test Connection result. Kept separate from savingStatus because it answers a
    // different question: Save persists, this proves the instance will actually
    // answer. On 9Router those are genuinely different outcomes — /v1/models
    // responds without a key while /v1/chat/completions does not.
    const [ninerouterTest, setNinerouterTest] = useState<{ testing: boolean; ok?: boolean; message?: string }>({ testing: false });
    const [ninerouterThinking, setNinerouterThinking] = useState('');
    // Per-model reasoning capability from the catalogue, so the thinking
    // dropdown offers what THIS model can actually do.
    const [ninerouterModelMeta, setNinerouterModelMeta] = useState<Record<string, { reasoning?: boolean; thinkingCanDisable?: boolean; thinkingFormat?: string }>>({});
    // Provider visibility filters. `disabledProviders` hides a provider's models
    // without touching its stored credential; `cloudEnabledModels[prov]` narrows
    // which of that provider's models reach the picker (empty = all).
    const [disabledProviders, setDisabledProviders] = useState<string[]>([]);
    const [cloudEnabledModels, setCloudEnabledModelsState] = useState<Record<string, string[]>>({});
    // Per-provider catalog, as last fetched from the provider API. Persisted in
    // CredentialsManager so it survives the settings-tab switch that unmounts this
    // panel (SettingsOverlay renders it behind `activeTab === 'ai-providers' &&`).
    const [cloudFetchedModels, setCloudFetchedModels] = useState<Record<string, ModelEntry[]>>({});
    const [cloudFetchedAt, setCloudFetchedAt] = useState<Record<string, number>>({});
    const [modelSaveError, setModelSaveError] = useState<Record<string, boolean>>({});

    // Status
    const [savedStatus, setSavedStatus] = useState<Record<string, boolean>>({});
    const [savingStatus, setSavingStatus] = useState<Record<string, boolean>>({});
    const [hasStoredKey, setHasStoredKey] = useState<Record<string, boolean>>({});
    const [testStatus, setTestStatus] = useState<Record<string, 'idle' | 'testing' | 'success' | 'error'>>({});
    const [testError, setTestError] = useState<Record<string, string>>({});
    /**
     * A key write the main process REFUSED (e.g. `credential_store_degraded`).
     * Before this, a failed save only stopped the spinner, so the user had no
     * way to tell a refused key from a saved one. Cleared on the next attempt.
     */
    const [keyWriteError, setKeyWriteError] = useState<Record<string, string>>({});
    const keyWriteFailureText = (result: { error?: string; message?: string } | undefined, action: 'save' | 'remove'): string =>
        result?.error === 'credential_store_degraded'
            ? (action === 'save'
                ? t('Could not save the key: your credential store is unavailable this session. Restart Meetingus and try again.')
                : t('Could not remove the key: your credential store is unavailable this session. Restart Meetingus and try again.'))
            : (result?.message || result?.error || (action === 'save' ? t('Could not save the key.') : t('Could not remove the key.')));

    // --- Custom Providers ---
    const [customProviders, setCustomProviders] = useState<CustomProvider[]>([]);
    const [isEditingCustom, setIsEditingCustom] = useState(false);
    const [editingProvider, setEditingProvider] = useState<CustomProvider | null>(null);
    const [customName, setCustomName] = useState('');
    const [customCurl, setCustomCurl] = useState('');
    const [customResponsePath, setCustomResponsePath] = useState('');
    // 'auto' = detect vision support from the template; 'on'/'off' = explicit override.
    const [customVision, setCustomVision] = useState<'auto' | 'on' | 'off'>('auto');
    const [curlError, setCurlError] = useState<string | null>(null);

    // --- Local (Ollama) ---
    const [ollamaModels, setOllamaModels] = useState<string[]>([]);
    // Whether a denied scope would ACTUALLY be handled on-device — answered by the
    // main process (LLMHelper.scopeFallbackAvailable) so this shares the enforcement
    // predicate instead of re-deriving it. Split because the gate passes
    // needsVision=true only for screenshots. Starts false/false so the privacy UI
    // never promises on-device handling before it knows.
    const [localFallback, setLocalFallback] = useState<{ text: boolean; vision: boolean }>({ text: false, vision: false });
    const [ollamaStatus, setOllamaStatus] = useState<'checking' | 'detected' | 'not-found' | 'fixing'>('checking');
    // "Reads images" for the installed Ollama models.
    const ollamaVisionIds = useMemo(() => ollamaModels.map(m => `ollama-${m}`), [ollamaModels]);
    const ollamaVision = useVisionStates(ollamaVisionIds, ollamaStatus === 'detected');
    const [ollamaVisionOpen, setOllamaVisionOpen] = useState<string | null>(null);
    const [ollamaRestarted, setOllamaRestarted] = useState(false);
    const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
    const [confirmBusy, setConfirmBusy] = useState(false);
    const [activeTab, setActiveTab] = useState<ProviderTabId>('cloud');
    const [selectedCloudProvider, setSelectedCloudProvider] = useState<CloudProviderId | 'antigravity' | 'codex-cli'>('gemini');
    const [isRefreshingOllama, setIsRefreshingOllama] = useState(false);

    // --- Local (Codex CLI) ---
    const [codexCliConfig, setCodexCliConfig] = useState({ enabled: false, path: 'codex', model: 'gpt-5.6-luna', timeoutMs: 60000, sandboxMode: 'read-only' as string, serviceTier: 'default', modelReasoningEffort: undefined as string | undefined });
    // The installed Codex CLI's model list (models_cache.json); null until read.
    const [codexModelCatalog, setCodexModelCatalog] = useState<CodexModelCatalogResult | null>(null);
    const [codexModelsRefreshing, setCodexModelsRefreshing] = useState(false);
    const codexModels = codexModelOptions(codexModelCatalog);
    const codexModelsFromCli = codexModelCatalog?.source === 'codex-cli' && codexModelCatalog.models.length > 0;
    const [codexCliStatus, setCodexCliStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
    const [codexCliError, setCodexCliError] = useState('');
    const [codexAuthAction, setCodexAuthAction] = useState<'idle' | 'status' | 'logout' | 'login' | 'doctor'>('idle');
    const [codexAuthStatus, setCodexAuthStatus] = useState<'idle' | 'success' | 'error'>('idle');
    const [codexAuthMessage, setCodexAuthMessage] = useState('');

    // --- ChatGPT OAuth (new — replaces `codex login` CLI subprocess) ---
    // The OAuth flow runs entirely in the main process; the renderer just
    // kicks it off and listens for IPC events. We keep the auth state
    // visible so the user can see who's signed in and re-auth / sign out
    // without leaving Settings.
    const [codexOauthStatus, setCodexOauthStatus] = useState<CodexSignInStatus>({ signedIn: false });
    const [codexOauthInProgress, setCodexOauthInProgress] = useState(false);
    const [antigravityStatus, setAntigravityStatus] = useState({ signedIn: false, inProgress: false, expiresAt: undefined as number | undefined, verificationRequired: false });
    const [antigravityModels, setAntigravityModels] = useState<{ id: string; label: string }[]>([]);
    const [antigravityError, setAntigravityError] = useState('');
    const [antigravityBusy, setAntigravityBusy] = useState(false);
    const antigravityLoad = useRef(0);

    useEffect(() => window.electronAPI.onAntigravityStatusChanged?.((status) => {
        ++antigravityLoad.current;
        setAntigravityStatus({ signedIn: status.signedIn, inProgress: status.inProgress, expiresAt: status.expiresAt, verificationRequired: status.verificationRequired === true });
        if (!status.signedIn) setAntigravityModels([]);
        setAntigravityError(status.error || '');
    }), []);

    const loadAntigravity = async (force = false) => {
        const run = ++antigravityLoad.current;
        if (!window.electronAPI.antigravityStatus) return;
        try {
            const status = await window.electronAPI.antigravityStatus();
            const result = status.signedIn ? await window.electronAPI.antigravityModels(force) : null;
            if (run !== antigravityLoad.current) return;
            setAntigravityStatus({ signedIn: status.signedIn, inProgress: status.inProgress, expiresAt: status.expiresAt, verificationRequired: status.verificationRequired === true });
            if (!status.signedIn || result?.success) setAntigravityModels(result?.models || []);
            setAntigravityError(result?.error || status.error || '');
        } catch {
            if (run === antigravityLoad.current) setAntigravityError(t('Could not load Antigravity status. Try again.'));
        }
    };

    const runAntigravityAction = async (action: 'login' | 'logout' | 'models') => {
        setAntigravityBusy(true);
        setAntigravityError('');
        try {
            if (action === 'models') { await loadAntigravity(true); return; }
            const result = await (action === 'login' ? window.electronAPI.antigravityStartLogin()
                : window.electronAPI.antigravitySignOut());
            await loadAntigravity();
            if (!result.success) setAntigravityError(result.error || t('Antigravity request failed. Try again.'));
        } catch {
            setAntigravityError(t('Could not reach Antigravity. Try again.'));
        } finally { setAntigravityBusy(false); }
    };

    // --- Default Model ---
    // UNION, not a pick. 3.8-flash is this branch's bump and main has no
    // reference to it at all (IntelligenceManager.ts, LLMHelper.ts, re-probed
    // 2026-09-03), so the model default takes the branch side; the three
    // Direct Assist states are main's and are additive.
    const [defaultModel, setDefaultModel] = useState<string>('gemini-3.8-flash');
    // 'auto' means unset: use the measured per-provider ladder, not a slow default.
    const [fastModel, setFastModel] = useState<string>('auto');
    // Only the ids the fast path can actually dispatch. Main owns the provider
    // classifiers, so we ASK it rather than re-deriving them here - a second copy
    // would drift, and drift here means offering a pick that silently does nothing.
    // null = not answered yet.
    const [fastModelDispatchable, setFastModelDispatchable] = useState<string[] | null>(null);
    const [directAssistEnabled, setDirectAssistEnabled] = useState(false);
    const [directAssistBusy, setDirectAssistBusy] = useState(false);
    const [directAssistError, setDirectAssistError] = useState('');
    const [fastResponseMode, setFastResponseMode] = useState(false);
    const [credentialsLoaded, setCredentialsLoaded] = useState(false);
    // Fast Response Mode answers with the Background Model when one is picked
    // (LLMHelper.openFastModelStream). On Auto it is the fastest connected
    // candidate by this computer's own measurements (LLMHelper.autoFastPick) —
    // Groq, DeepSeek, Gemini, Meetingus, OpenAI, Codex or Claude — so no
    // particular provider is required.
    // `disabledProviders`, not isProviderEnabled(): that is declared further down.
    // Availability reads the PICK, not fastModelDispatchable: that list arrives
    // asynchronously after credentials load, and the enforcement effect below
    // would persist the switch OFF in the gap.
    const hasFastModelPick = fastModel !== 'auto';
    // AVAILABILITY is key-based, ignoring the provider on/off switches: it drives
    // the effect below that saves Fast Response OFF, and switching Groq off for a
    // moment must not wipe the user's Fast Response setting for good. Whether it
    // APPLIES right now (switches included) is the mirror further down.
    const hasAutoFastKey = AUTO_FAST_VENDORS.some((p) => !!hasStoredKey[p]);
    const canUseFastMode = !!(hasFastModelPick || hasAutoFastKey || hasStoredKey.groq || hasStoredKey.meetingus || (codexCliConfig.enabled && codexOauthStatus.signedIn));
    // A candidate Auto can use NOW — LLMHelper.fastFamilyReady(): key or sign-in
    // AND switched on (Codex: isCodexAvailable() reads its switch too).
    const hasAutoCandidate = AUTO_FAST_VENDORS.some((p) => hasStoredKey[p] && !disabledProviders.includes(p))
        || (!!hasStoredKey.meetingus && !disabledProviders.includes('meetingus'))
        || (codexCliConfig.enabled && codexOauthStatus.signedIn && !disabledProviders.includes('codex-cli'));
    // Mirror of LLMHelper.activeIsSelfHosted(): on Auto, a turn for the user's
    // own endpoint never goes to another vendor.
    const activeIsSelfHosted = defaultModel.startsWith('litellm/') || defaultModel.startsWith('ninerouter/')
        || customProviders.some((p) => p.id === defaultModel);
    // Mirror of LLMHelper's fast gates. A dispatchable pick applies to any
    // Active Model except a local one. Auto applies to any Active Model except a
    // local one, an explicitly chosen Codex model (issue #315) or the user's own
    // endpoint. Antigravity answers before either. Availability
    // (canUseFastMode) is about keys and the pick; this is about the MODEL, and
    // it is what the inline hint below tells the user.
    // An unanswered dispatchable list (null) is not "unavailable" — it is still
    // loading, and saying otherwise flashes the warning on every open.
    const fastModelPickApplies = hasFastModelPick
        && (fastModelDispatchable === null || fastModelDispatchable.includes(fastModel))
        && !defaultModel.startsWith('ollama-');
    // Only a gateway-only (or keyless) install lands here: gateways have no fast
    // tier of their own, so the user names one in Background Model. With nothing
    // to pick yet — no key, or an opt-in gateway (OpenRouter, LiteLLM) with no
    // model ticked — the fix is in the provider cards below.
    const fastModeUnavailableNote = fastModelDispatchable?.length
        ? t('Pick a Background Model to turn this on.')
        : t('Add a cloud model below, then pick it as the Background Model.');
    const autoFastTierApplies = !hasFastModelPick && hasAutoCandidate && !activeIsSelfHosted
        && !defaultModel.startsWith('ollama-') && !defaultModel.startsWith('codex-cli');
    const fastModeAppliesToActiveModel = !defaultModel.startsWith('antigravity:') && (fastModelPickApplies || autoFastTierApplies);

    // --- Dynamic Model Discovery ---
    const [preferredModels, setPreferredModels] = useState<Record<string, string>>({});

    // --- Screen Understanding (vision routing) ---
    const [screenUnderstandingMode, setScreenUnderstandingMode] = useState<'vision_first' | 'vision_only' | 'private_vision'>('vision_first');
    const [technicalInterviewVisionFirst, setTechnicalInterviewVisionFirst] = useState<boolean>(true);

    // --- Cloud Provider Data Scopes (fail-closed cloud share controls) ---
    // The scope badges below pop in when a row is switched off, but not while
    // the saved scopes are still arriving (their own read, not credentials').
    const [providerDataScopes, setProviderDataScopes] = useState<{ transcript?: boolean; screenshots?: boolean; reference_files?: boolean; profile_history?: boolean; embeddings?: boolean; post_call_summary?: boolean }>({});

    // `screenUnderstandingMode` is one enum with three values, but it answers two
    // independent user questions. Presenting it as three radios forced the user to
    // read our provider-fallback architecture; presenting it as two switches asks
    // what they actually care about.
    //
    //   local-only OFF + require OFF  -> 'vision_first'   (cascade, most permissive)
    //   local-only OFF + require ON   -> 'vision_only'    (never silently drop)
    //   local-only ON                 -> 'private_vision' (local vision only)
    //
    // 'private_vision' already requires a local vision provider, so the require
    // switch is implied — and disabled — while local-only is on. Both switches stay
    // in ONE card on purpose: they write the same enum, so splitting them across
    // tabs would let one clobber the other's choice.
    const visionLocalOnly = screenUnderstandingMode === 'private_vision';
    const visionRequired = screenUnderstandingMode === 'vision_only' || visionLocalOnly;

    // Three enum values, two switches — so 'private_vision' cannot represent what
    // the "Require" switch was set to before local-only was turned on. Deriving it
    // (`visionRequired` above is true whenever local-only is) meant turning
    // local-only back OFF resolved `required` as true and landed on 'vision_only',
    // never 'vision_first'. A switch the user never touched silently latched ON and
    // there was no UI path back to the default. Remembering the pre-local-only
    // value restores the round-trip WITHIN A MOUNT — this is a ref, not persisted
    // state, so closing Settings between the two toggles loses it and leaving
    // local-only lands on 'vision_first'. That is the safe direction (the old bug
    // latched "Require" ON with no way back); persisting it would need a second
    // stored field, which the enum deliberately does not have.
    const requiredBeforeLocalOnly = useRef<boolean | null>(null);

    const applyVisionMode = async (localOnly: boolean, required: boolean) => {
        // Snapshot what a refused write has to be rolled back TO. Both of these
        // are mutated below, so capture before, not after.
        const previousMode = screenUnderstandingMode;
        const previousRequiredBefore = requiredBeforeLocalOnly.current;

        let effectiveRequired = required;
        if (localOnly && !visionLocalOnly) {
            // Entering local-only: stash what "Require" really was, since the
            // enum is about to stop being able to express it.
            requiredBeforeLocalOnly.current = screenUnderstandingMode === 'vision_only';
        } else if (!localOnly && visionLocalOnly) {
            // Leaving local-only: restore it rather than reading it back off the
            // derived value, which is unconditionally true while local-only is on.
            effectiveRequired = requiredBeforeLocalOnly.current ?? false;
            requiredBeforeLocalOnly.current = null;
        }
        const mode = localOnly ? 'private_vision' : (effectiveRequired ? 'vision_only' : 'vision_first');
        setScreenUnderstandingMode(mode);

        // CR-04 follow-up: the handler refuses when the settings store is degraded
        // and — correctly — no longer broadcasts, so the
        // onScreenUnderstandingModeChanged subscription that normally re-converges
        // this component never fires. Setting local state optimistically and
        // ignoring the result therefore left THIS window showing a privacy mode
        // that was never saved, while main and disk held the old one. On a setting
        // whose copy promises "cloud vision is never called", a mode the UI only
        // THINKS it is in is not cosmetic. Roll back on refusal.
        try {
            const res = await window.electronAPI?.setScreenUnderstandingMode?.(mode);
            if (res && res.success === false) {
                setScreenUnderstandingMode(previousMode);
                requiredBeforeLocalOnly.current = previousRequiredBefore;
                console.warn('[AIProviders] screen-understanding mode was not saved:', res.error);
            }
        } catch (e) {
            // Now that this is awaited, a rejected IPC would surface as an
            // unhandled rejection from an onChange handler. A failed write must
            // roll the switch back for the same reason a refused one does.
            setScreenUnderstandingMode(previousMode);
            requiredBeforeLocalOnly.current = previousRequiredBefore;
            console.warn('[AIProviders] screen-understanding mode write failed:', e);
        }
    };

    // Where a disabled scope's data actually goes. Must match ENFORCEMENT
    // (LLMHelper.scopeFallbackAvailable), not `ollamaModels.length > 0` — which
    // counted `nomic-embed-text` as a vision fallback AND ignored that the gate
    // only fires when Ollama is the selected provider.
    // The gate computes needsVision ONCE PER TURN, as
    // `deniedOutboundScopes.includes('screenshots')` — not per scope. So when
    // Screenshots is also denied, a turn carrying an image resolves the local
    // fallback for EVERY denied scope against the vision-capable predicate.
    // Keying each row on its own scope in isolation over-promised: with
    // Transcripts+Screenshots off and a text-only Ollama, the Transcripts row
    // claimed "On-device" while the real gate refused the turn.
    const localFallbackFor = (key: string) =>
        (key === 'screenshots' || providerDataScopes.screenshots === false)
            ? localFallback.vision
            : localFallback.text;
    // Card-level shorthand: the Screenshots card is about images, so it asks the
    // vision question.
    const localFallbackAvailable = localFallback.vision;
    const disabledScopeCount = SCOPE_ROWS.filter(r => providerDataScopes[r.key] === false).length;

    // Load Initial Data
    useEffect(() => {
        const loadCredentials = async () => {
            try {
                setCredentialsLoaded(false);
                // Load credentials FIRST so canUseFastMode is correct before we set fastResponseMode.
                // If we set fastResponseMode before hasStoredKey is populated, the enforcement
                // effect below fires with canUseFastMode=false and immediately resets fast mode
                // to false — writing that reset back to SettingsManager on every startup.
                //
                // The persisted default model is read in the SAME round trip, not after
                // the Codex / Antigravity / custom-provider loads below. Read last, the
                // `useState` initial value stayed on screen for that whole chain, and
                // once hasStoredKey made it a real option (any Gemini key does) the
                // Active Model picker showed Gemini for a beat before switching to the
                // actual default, e.g. Meetingus API. Both setters now land in one render.
                const [creds, persistedDefault] = await Promise.all([
                    // @ts-ignore
                    window.electronAPI?.getStoredCredentials?.(),
                    window.electronAPI?.getDefaultModel?.().catch(() => null),
                ]);
                if (persistedDefault?.model) setDefaultModel(persistedDefault.model);
                if (creds) {
                    setHasStoredKey({
                        gemini: creds.hasGeminiKey,
                        groq: creds.hasGroqKey,
                        openai: creds.hasOpenaiKey,
                        claude: creds.hasClaudeKey,
                        deepseek: creds.hasDeepseekKey || false,
                        minimax: (creds as any).hasMinimaxKey || false,
                        vercel: (creds as any).hasVercelKey || false,
                        nvidia_nim: creds.hasNvidiaNimKey || false,
                        openrouter: (creds as any).hasOpenrouterKey || false,
                        // Base URL, not key: a stock 9Router runs keyless.
                        ninerouter: (creds as any).hasNinerouterBaseURL || false,
                        opencode: (creds as any).hasOpencodeKey || false,
                        meetingus: creds.hasMeetingusKey || false
                    });
                    setActiveSttProvider((creds as any).sttProvider || 'none');
                    setNinerouterBaseURL((creds as any).ninerouterBaseURL || '');
                    setNinerouterMaxTokens((creds as any).ninerouterMaxTokens ? String((creds as any).ninerouterMaxTokens) : '');
                    setNinerouterThinking((creds as any).ninerouterThinking || '');
                    setNinerouterModelMeta((creds as any).ninerouterModelMeta || {});
                    // Load preferred models
                    const pm: Record<string, string> = {};
                    if (creds.geminiPreferredModel) pm.gemini = creds.geminiPreferredModel;
                    if (creds.groqPreferredModel) pm.groq = creds.groqPreferredModel;
                    if (creds.openaiPreferredModel) pm.openai = creds.openaiPreferredModel;
                    if (creds.claudePreferredModel) pm.claude = creds.claudePreferredModel;
                    if (creds.deepseekPreferredModel) pm.deepseek = creds.deepseekPreferredModel;
                    if ((creds as any).minimaxPreferredModel) pm.minimax = (creds as any).minimaxPreferredModel;
                    if ((creds as any).vercelPreferredModel) pm.vercel = (creds as any).vercelPreferredModel;
                    if (creds.nvidia_nimPreferredModel) pm.nvidia_nim = creds.nvidia_nimPreferredModel;
                    if ((creds as any).openrouterPreferredModel) pm.openrouter = (creds as any).openrouterPreferredModel;
                    if ((creds as any).ninerouterPreferredModel) pm.ninerouter = (creds as any).ninerouterPreferredModel;
                    if ((creds as any).opencodePreferredModel) pm.opencode = (creds as any).opencodePreferredModel;
                    setDisabledProviders(Array.isArray(creds.disabledProviders) ? creds.disabledProviders : []);
                    setCloudEnabledModelsState(creds.cloudEnabledModels || {});
                    window.electronAPI?.getCloudFetchedModels?.()
                        .then((res: { models?: Record<string, ModelEntry[]>; fetchedAt?: Record<string, number> }) => {
                            if (res?.models) setCloudFetchedModels(res.models);
                            if (res?.fetchedAt) setCloudFetchedAt(res.fetchedAt);
                        })
                        .catch(() => {});
                    setPreferredModels(pm);

                    // Is retrieval actually running on OpenRouter right now? Only
                    // asked when a key exists, so an install that has never seen
                    // OpenRouter makes no IPC calls. Both are best-effort: a
                    // failure leaves the flag false, which downgrades the remove
                    // dialog to its generic copy rather than inventing a warning.
                    if ((creds as any).hasOpenrouterKey) void refreshOpenrouterRetrievalCoupling();
                }

                // Now it's safe to read fast mode — hasStoredKey is already set so
                // canUseFastMode will be correct when the enforcement effect runs.
                // @ts-ignore
                const cliConfig = await window.electronAPI?.getCodexCliConfig?.();
                if (cliConfig) setCodexCliConfig(cliConfig as typeof codexCliConfig);
                const cliCatalog = await window.electronAPI?.getCodexCliModels?.().catch(() => null);
                if (cliCatalog) setCodexModelCatalog(cliCatalog);

                // Codex OAuth status — read once on mount so the Settings UI
                // shows the right state without waiting for a user click.
                const signIn = await readCodexSignInStatus();
                if (signIn) setCodexOauthStatus(signIn);

                const fastMode = await window.electronAPI?.getGroqFastTextMode();
                await loadAntigravity();
                if (fastMode) setFastResponseMode(fastMode.enabled);

                // @ts-ignore
                const custom = await window.electronAPI?.getCustomProviders();
                if (custom) {
                    setCustomProviders(custom);
                }

                // Load the persisted fast model. null on disk means "Auto".
                // @ts-ignore
                const fastResult = await window.electronAPI?.getFastModel?.();
                setFastModel(fastResult?.model || 'auto');

                const directEnabled = await window.electronAPI?.getDirectAssistEnabled?.();
                setDirectAssistEnabled(directEnabled === true);

                // Check Ollama
                checkOllama();

                // Mark credentials as fully loaded only after custom/default model
                // state is refreshed, so the stale-default guard doesn't reset a
                // still-loading custom/LiteLLM/Codex selection.
                setCredentialsLoaded(true);

            } catch (e) {
                console.error("Failed to load settings:", e);
                setCredentialsLoaded(true); // Unblock even on error
            }
        };
        loadCredentials();

        // Listen for changes from other windows (2-way sync)
        const unsubs: Array<() => void> = [];
        if (window.electronAPI?.onGroqFastTextChanged) {
            // @ts-ignore
            unsubs.push(window.electronAPI.onGroqFastTextChanged((enabled: boolean) => {
                setFastResponseMode(enabled);
                localStorage.setItem('meetingus_groq_fast_text', String(enabled));
            }));
        }
        if (window.electronAPI?.onDirectAssistEnabledChanged) {
            unsubs.push(window.electronAPI.onDirectAssistEnabledChanged((enabled: boolean) => {
                setDirectAssistEnabled(enabled === true);
                setDirectAssistError('');
            }));
        }
        if (window.electronAPI?.onCredentialsChanged) {
            // @ts-ignore
            unsubs.push(window.electronAPI.onCredentialsChanged(() => {
                loadCredentials();
            }));
        }
        if (window.electronAPI?.onLiveCatalogUpdated) {
            unsubs.push(window.electronAPI.onLiveCatalogUpdated(() => {
                loadCredentials();
            }));
        }
        return () => { unsubs.forEach(unsub => unsub?.()); };
    }, []);

    const isCodexReady = codexCliConfig.enabled && codexOauthStatus.signedIn;

    // Mirrors modelAvailable() in ipcHandlers.ts. Both surfaces must agree: this
    // one decides what the user can pick, that one decides what routing will
    // accept. If they diverge, the picker offers models the router rejects.
    const isProviderEnabled = (provider: string) => !disabledProviders.includes(provider);
    const isModelEnabled = (provider: string, modelId: string) =>
        isModelAllowed(provider, modelId, cloudEnabledModels[provider] || []);

    /**
     * The full model universe for a provider: presets ∪ persisted catalog ∪ every
     * id already in the allow-list.
     *
     * That third term is load-bearing. It guarantees an allow-listed id ALWAYS has
     * a row, even when the catalog is missing (never fetched, cleared on key
     * rotation, or a failed persist). Without it the card would show "3 / 3" while
     * silently filtering the picker by 12 invisible selections — and the toggle
     * normalisation below would then collapse against the wrong cardinality and
     * wipe them.
     */
    const effectiveModels = useCallback((provider: string): ModelEntry[] => {
        const out: ModelEntry[] = [];
        const seen = new Set<string>();
        const push = (id: string, label: string) => {
            if (!id || seen.has(id)) return;
            seen.add(id);
            out.push({ id, label });
        };
        // Presets, or for a LIVE_CATALOGUE_PROVIDERS entry with a fetched
        // catalogue, that catalogue alone: its retired presets would only 503.
        cloudModelRows(provider, cloudFetchedModels).forEach(({ id, name }) => push(id, name));
        // Same shape as 9Router: no preset table, no cloudFetchedModels entry.
        // The universe is whatever the instance reported, held UNPREFIXED in
        // `ninerouterModels`, so the prefix is added here and the allow-list
        // stores the same `ninerouter/<id>` ids modelAvailable() compares.
        if (provider === 'ninerouter') ninerouterModels.forEach(m => push(`ninerouter/${m}`, gatewayModelLabel(m)));
        // OpenCode, same shape: `opencodeModels` holds PREFIXED ids (the IPC
        // returns them that way), so only the label needs stripping.
        if (provider === 'opencode') opencodeModels.forEach(m => push(m, gatewayModelLabel(m)));
        // Antigravity is the same shape of problem as LiteLLM: no preset table, and
        // `cloudFetchedModels` is written only from getCloudFetchedModels(), which
        // covers the key-backed providers and never the OAuth ones. Without this the
        // universe is EMPTY, and handleToggleModel's "empty allow-list means all"
        // branch then materialises `universe` — nothing — so un-ticking one row
        // persisted an allow-list containing ONLY that row. Measured before the fix:
        // un-ticking the 2nd of 4 models took the summary from "All 4" to "1 / 4" and
        // moved the default onto the row just un-ticked. handleBulkToggleModels reads
        // the same universe and had the same landmine.
        //
        // Prefixed, because `antigravity:<id>` is the form the allow-list, the picker
        // and modelAvailable() in ipcHandlers.ts all compare against.
        if (provider === 'antigravity') antigravityModels.forEach(m => push(`antigravity:${m.id}`, m.label || m.id));
        // Codex: same shape again, prefixed `codex-cli:<id>` like the picker and
        // modelAvailable(). The Codex default keeps a row even when the installed
        // CLI's catalogue dropped it, so it stays visible and can be moved.
        if (provider === 'codex-cli') {
            codexModels.forEach(m => push(codexCliSelectorId(m.id), m.name));
            push(codexCliSelectorId(codexCliConfig.model), codexModelsFromCli
                ? `${prettifyModelId(codexCliConfig.model)} (${t('not in your Codex CLI list')})`
                : prettifyModelId(codexCliConfig.model));
            // Ticked models the catalogue has since dropped, named without the prefix.
            (cloudEnabledModels[provider] || []).forEach(id => push(id, prettifyModelId(id.replace(/^codex-cli:/, ''))));
        }
        (cloudFetchedModels[provider] || []).forEach(m => push(m.id, m.label || m.id));
        // Allow-listed ids with no catalog entry still get a row, labelled as best we can.
        // LiteLLM ids are proxy literals, so they take the segment label rather than
        // prettifyModelId — which would render `litellm/openai/gpt-4o` as
        // "Litellm/Openai/Gpt 4o".
        (cloudEnabledModels[provider] || []).forEach(id =>
            push(id, (provider === 'ninerouter' || provider === 'opencode') ? gatewayModelLabel(id) : prettifyModelId(id)));
        return out;
    }, [cloudFetchedModels, cloudEnabledModels, litellmModels, ninerouterModels, opencodeModels, antigravityModels, codexModelCatalog, codexCliConfig.model, t]);

    /**
     * The Background Model picker's options: Auto, plus only the models the fast
     * path can actually run.
     *
     * Until main answers the filter IPC we offer ONLY Auto (plus whatever is
     * already saved), so the full unfiltered list never flashes up as selectable.
     * A saved-but-unsupported pick stays visible and labelled rather than being
     * silently dropped - dropping it would render an empty control while the id
     * is still persisted, and rewriting it would change a setting the user chose.
     */
    const buildAvailableModelOptions = (ignoreAllowList = false): { id: string; name: string }[] => {
        const opts: { id: string; name: string }[] = [];

        if (hasStoredKey.meetingus && isProviderEnabled('meetingus')) {
            opts.push({ id: 'meetingus', name: 'Meetingus API' });
        }

        for (const [prov, cfg] of Object.entries(STANDARD_CLOUD_MODELS)) {
            if (!hasStoredKey[prov as keyof typeof hasStoredKey]) continue;
            if (!isProviderEnabled(prov)) continue;
            // Every allow-listed model reaches the picker — not just the preferred one.
            // Previously `preferredModels[prov]` was the ONLY bridge for a non-preset
            // id, which made allow-listing a fetched model a placebo: the user could
            // tick it and it would never appear.
            const seenForProv = new Set<string>();
            effectiveModels(prov).forEach(({ id, label }) => {
                if ((!ignoreAllowList && !isModelEnabled(prov, id)) || seenForProv.has(id)) return;
                seenForProv.add(id);
                opts.push({ id, name: label });
            });
            const pm = preferredModels[prov as keyof typeof preferredModels];
            if (pm && !seenForProv.has(pm) && (ignoreAllowList || isModelEnabled(prov, pm))) {
                opts.push({ id: pm, name: prettifyModelId(pm) });
            }
        }
        // Same allow-list gate as every cloud card. The bare entry runs the Codex
        // default, so it is listed exactly when that model is ticked
        // (modelAvailable in ipcHandlers.ts reads it the same way).
        if (isCodexReady && isProviderEnabled('codex-cli')) {
            const configuredName = codexModels.find(model => model.id === codexCliConfig.model)?.name || prettifyModelId(codexCliConfig.model);
            if (ignoreAllowList || isModelEnabled('codex-cli', codexCliSelectorId(codexCliConfig.model))) {
                opts.push({ id: CODEX_CLI_MODEL.id, name: `${CODEX_CLI_MODEL.name} (${configuredName})` });
            }
            codexModels.forEach(model => {
                const id = codexCliSelectorId(model.id);
                if ((ignoreAllowList || isModelEnabled('codex-cli', id)) && !opts.find(o => o.id === id)) {
                    opts.push({ id, name: `${CODEX_CLI_MODEL.name}: ${model.name}` });
                }
            });
        }
        if (antigravityStatus.signedIn && isProviderEnabled('antigravity')) {
            antigravityModels.forEach(({ id, label }) => {
                const selectorId = `antigravity:${id}`;
                if (ignoreAllowList || isModelEnabled('antigravity', selectorId)) opts.push({ id: selectorId, name: `${label} (Antigravity)` });
            });
        }
        if (hasStoredKey.ninerouter && isProviderEnabled('ninerouter')) {
            // Same allow-list gate, same reason: without it the instance's whole
            // catalogue reaches the picker while modelAvailable() filters it, and
            // the two surfaces disagree.
            ninerouterModels.forEach(model => {
                const id = `ninerouter/${model}`;
                if (!ignoreAllowList && !isModelEnabled('ninerouter', id)) return;
                opts.push({ id, name: `${gatewayModelLabel(model)} (9Router)` });
            });
        }
        if (hasStoredKey.opencode && isProviderEnabled('opencode')) {
            // Same allow-list gate. `opencodeModels` is already prefixed.
            opencodeModels.forEach(model => {
                if (!ignoreAllowList && !isModelEnabled('opencode', model)) return;
                if (opts.some(o => o.id === model)) return; // presets already added above
                opts.push({ id: model, name: `${gatewayModelLabel(model)} (OpenCode)` });
            });
        }
        if (isProviderEnabled('custom')) {
            customProviders.forEach(p => opts.push({ id: p.id, name: p.name }));
        }
        if (isProviderEnabled('ollama')) {
            ollamaModels.forEach(m => opts.push({ id: `ollama-${m}`, name: `${m} (Local)` }));
        }
        return opts;
    };

    const fastModelCandidateKey = buildAvailableModelOptions().map((o) => o.id).join(',');
    useEffect(() => {
        let cancelled = false;
        const ids = fastModelCandidateKey ? fastModelCandidateKey.split(',') : [];
        window.electronAPI?.filterFastModelCandidates?.(ids)
            .then((r) => { if (!cancelled) setFastModelDispatchable(r?.ids ?? []); })
            .catch(() => { if (!cancelled) setFastModelDispatchable([]); });
        return () => { cancelled = true; };
    }, [fastModelCandidateKey]);

    useEffect(() => {
        if (!credentialsLoaded || fastModel === 'auto') return;
        const ids = fastModelCandidateKey ? fastModelCandidateKey.split(',') : [];
        if (ids.length === 0 || ids.includes(fastModel)) return;
        setFastModel('auto');
        window.electronAPI?.setFastModel?.(null).catch(() => {});
    }, [credentialsLoaded, fastModel, fastModelCandidateKey]);

    const buildFastModelOptions = (): { id: string; name: string }[] => {
        const all = buildAvailableModelOptions();
        const allowed = fastModelDispatchable === null
            ? []
            : all.filter((o) => fastModelDispatchable.includes(o.id));
        const opts = [{ id: 'auto', name: t('Auto') }, ...allowed];
        if (fastModel !== 'auto' && !allowed.some((o) => o.id === fastModel)) {
            const saved = all.find((o) => o.id === fastModel);
            opts.push({ id: fastModel, name: `${saved?.name ?? fastModel} ${t('(not supported)')}` });
        }
        return opts;
    };


    // Keep the persisted default model from pointing at a provider the user just
    // removed/signed out of. This turns credential changes into immediate routing
    // changes instead of waiting for a failing request to discover stale state.
    useEffect(() => {
        if (!credentialsLoaded) return;
        if (defaultModel.startsWith('antigravity:') && antigravityStatus.signedIn && antigravityError) return;
        const opts = buildAvailableModelOptions();
        if (!defaultModel || opts.some(o => o.id === defaultModel) || opts.length === 0) return;
        // A Codex model that is no longer offered (the CLI catalogue dropped it,
        // or it was a preset the ChatGPT backend now rejects, or it was un-ticked
        // in the Codex card) falls back to the Codex entry itself, then to any
        // Codex model still ticked — never to whichever provider happens to be first.
        const next = (defaultModel.startsWith('antigravity:')
            ? opts.find(option => option.id.startsWith('antigravity:'))?.id : undefined)
            || (defaultModel.startsWith(CODEX_CLI_MODEL.id)
                ? (opts.find(option => option.id === CODEX_CLI_MODEL.id)
                    ?? opts.find(option => option.id.startsWith(`${CODEX_CLI_MODEL.id}:`)))?.id : undefined)
            || opts[0].id;
        setDefaultModel(next);
        window.electronAPI?.setDefaultModel?.(next).catch(console.error);
    }, [credentialsLoaded, defaultModel, hasStoredKey, preferredModels, isCodexReady, codexCliConfig.model, codexModelCatalog, customProviders, ollamaModels, litellmModels, ninerouterModels, disabledProviders, cloudEnabledModels, antigravityStatus.signedIn, antigravityModels, antigravityError]);

    // Load 9Router ids only while configured, so the
    // active-model selector cannot offer stale `ninerouter/...` choices after the
    // instance is removed. Keyed on the base URL too, because repointing at a
    // different instance invalidates the catalogue — which models a 9Router
    // serves depends on which upstream accounts its owner has connected.
    useEffect(() => {
        let cancelled = false;
        if (!hasStoredKey.ninerouter) {
            setNinerouterModels([]);
            return;
        }
        window.electronAPI?.getAvailableNinerouterModels?.()
            .then((models) => {
                if (!cancelled) setNinerouterModels(Array.isArray(models) ? models.filter(Boolean) : []);
            })
            .catch(() => {
                if (!cancelled) setNinerouterModels([]);
            });
        return () => { cancelled = true; };
    }, [hasStoredKey.ninerouter, ninerouterBaseURL]);

    // Same rule for OpenCode: load its ids only while configured, so the
    // active-model selector cannot offer stale `opencode/...` choices after the
    // key is removed. Keyed on the stored key presence only — the catalogue is
    // scoped to the key's workspace, and removing the key clears it main-side.
    useEffect(() => {
        let cancelled = false;
        if (!hasStoredKey.opencode) {
            setOpencodeModels([]);
            return;
        }
        window.electronAPI?.getAvailableOpencodeModels?.()
            .then((models) => {
                if (!cancelled) setOpencodeModels(Array.isArray(models) ? models.filter(Boolean) : []);
            })
            .catch(() => {
                if (!cancelled) setOpencodeModels([]);
            });
        return () => { cancelled = true; };
    }, [hasStoredKey.opencode]);

    // Switch a whole provider off/on. The credential is left untouched — this is
    // the difference between "I'm not using this right now" and "delete my key".
    const handleToggleProvider = async (provider: string, enabled: boolean) => {
        const next = enabled
            ? disabledProviders.filter(p => p !== provider)
            : [...disabledProviders.filter(p => p !== provider), provider];
        setDisabledProviders(next);
        try {
            await window.electronAPI?.setDisabledProviders?.(next);
        } catch (e) {
            console.error('Failed to persist disabled providers:', e);
        }
    };

    // Narrow which of a provider's models reach the picker. An empty list means
    // "all" — so un-checking the last remaining model re-enables all of them
    // rather than leaving the provider silently empty. Use the provider toggle to
    // hide a provider outright.
    // Codex keeps its default in codexCliConfig.model, not preferredModels, so the
    // default-moving above never reached it: un-ticking the Codex default left
    // the "default" badge on an un-ticked row, and the bare Codex entry (which
    // runs that model) vanished from every picker. Same rule as the others:
    // move it to the first model still ticked.
    const moveCodexDefaultIfUnticked = (allowList: string[]) => {
        const current = codexCliSelectorId(codexCliConfig.model);
        if (allowList.length === 0 || isModelAllowed(CODEX_CLI_MODEL.id, current, allowList)) return;
        const moved = allowList[0].slice(`${CODEX_CLI_MODEL.id}:`.length);
        void saveCodexCliConfig({ ...codexCliConfig, model: moved })
            .catch((e: unknown) => console.error('Failed to move the Codex default model:', e));
    };

    const handleToggleModel = async (provider: string, modelId: string) => {
        const universe = effectiveModels(provider).map(m => m.id);
        const current = cloudEnabledModels[provider] || [];
        const optIn = isOptInModelProvider(provider);
        // An empty allow-list means "all", so the first un-check has to materialise
        // the full set minus the one being removed. The set is the EFFECTIVE universe,
        // not just the presets — normalising against presets while the list also holds
        // fetched ids collapses at the wrong cardinality and wipes the selection.
        //
        // For an OPT-IN provider empty already means "none", so there is nothing to
        // materialise — the stored list IS the selection and starts empty.
        const effective = optIn ? current : (current.length === 0 ? universe : current);
        const nextList = effective.includes(modelId)
            ? effective.filter(id => id !== modelId)
            : [...effective, modelId];
        // Everything selected → store [] (no filter). Never store "none": the UI keeps
        // the last remaining row inert so this branch is unreachable from a click.
        //
        // Neither collapse may happen for an opt-in provider: [] means "none" there,
        // so folding a full selection into [] would silently deselect everything, and
        // un-checking the last model must be allowed to reach [] rather than being
        // read as "all".
        const normalised = optIn
            ? nextList
            : (nextList.length === 0 || nextList.length === universe.length) ? [] : nextList;
        const prev = cloudEnabledModels;
        setCloudEnabledModelsState(p => ({ ...p, [provider]: normalised }));

        // If the model just un-checked was this provider's default, move the default
        // rather than leaving it pointing outside the picker. `normalised === []` means
        // "all", so the default is still valid there and needs no move.
        const currentDefault = preferredModels[provider as keyof typeof preferredModels];
        if (currentDefault === modelId && normalised.length > 0) {
            const moved = normalised[0];
            setPreferredModels(p => ({ ...p, [provider]: moved }));
            window.electronAPI?.setProviderPreferredModel?.(provider as any, moved)
                .catch((e: unknown) => console.error('Failed to move default model:', e));
        }
        if (provider === CODEX_CLI_MODEL.id) moveCodexDefaultIfUnticked(normalised);
        try {
            const res = await window.electronAPI?.setCloudEnabledModels?.(provider, normalised);
            if (res && res.success === false) throw new Error(res.error || 'save failed');
        } catch (e) {
            // Optimistic writes must revert. Leaving the UI showing a state the disk
            // does not have is worse than the write failing visibly.
            console.error('Failed to persist enabled models:', e);
            setCloudEnabledModelsState(prev);
            setModelSaveError(p => ({ ...p, [provider]: true }));
            setTimeout(() => setModelSaveError(p => ({ ...p, [provider]: false })), 4000);
        }
    };

    /**
     * Tick or clear a whole set of models at once.
     *
     * Exists because an opt-in provider can front 300+ models: selecting a family
     * of them one checkbox at a time is not a real option. `ids` is whatever the
     * list is CURRENTLY showing (typed filter applied), so "gpt" → Select all
     * ticks the matches and leaves the other 290 alone.
     *
     * Shares handleToggleModel's normalisation rules exactly — including the
     * opt-in carve-outs — so a bulk action can never reach a state a sequence of
     * single clicks could not.
     */
    const handleBulkToggleModels = async (provider: string, ids: string[], enable: boolean) => {
        if (ids.length === 0) return;
        const universe = effectiveModels(provider).map(m => m.id);
        const optIn = isOptInModelProvider(provider);
        const current = cloudEnabledModels[provider] || [];
        const effective = optIn ? current : (current.length === 0 ? universe : current);
        const set = new Set(effective);
        ids.forEach(id => { if (enable) set.add(id); else set.delete(id); });
        // Rebuild through `universe` so the stored order stays the catalogue's
        // order rather than click order — the default-move below takes [0].
        const nextList = universe.filter(id => set.has(id));
        const normalised = optIn
            ? nextList
            : (nextList.length === 0 || nextList.length === universe.length) ? [] : nextList;

        const prev = cloudEnabledModels;
        setCloudEnabledModelsState(p => ({ ...p, [provider]: normalised }));

        // Same invariant handleToggleModel maintains: the default must never point
        // outside the allow-list. A bulk clear can drop it, so move it here too.
        const currentDefault = preferredModels[provider as keyof typeof preferredModels];
        if (currentDefault && !isModelAllowed(provider, currentDefault, normalised) && normalised.length > 0) {
            const moved = normalised[0];
            setPreferredModels(p => ({ ...p, [provider]: moved }));
            window.electronAPI?.setProviderPreferredModel?.(provider as any, moved)
                .catch((e: unknown) => console.error('Failed to move default model:', e));
        }
        if (provider === CODEX_CLI_MODEL.id) moveCodexDefaultIfUnticked(normalised);
        try {
            const res = await window.electronAPI?.setCloudEnabledModels?.(provider, normalised);
            if (res && res.success === false) throw new Error(res.error || 'save failed');
        } catch (e) {
            console.error('Failed to persist enabled models:', e);
            setCloudEnabledModelsState(prev);
            setModelSaveError(p => ({ ...p, [provider]: true }));
            setTimeout(() => setModelSaveError(p => ({ ...p, [provider]: false })), 4000);
        }
    };

    /**
     * Promote a model to this provider's default.
     *
     * Invariant: the default is ALWAYS allow-listed. Otherwise the provider defaults
     * to a model the picker refuses to show — the exact incoherence merging the two
     * controls exists to abolish.
     *
     * That makes this TWO writes when the model is not yet allow-listed, so the order
     * and the rollback matter. Allow-list first: "allow-listed but not default" is a
     * perfectly coherent resting state, while "default but not allow-listed" is the
     * state being abolished. If the process dies between the writes, we land on the
     * harmless one.
     */
    const handleSetDefaultModel = async (provider: string, modelId: string) => {
        const prevEnabled = cloudEnabledModels;
        const prevPreferred = preferredModels;
        const current = cloudEnabledModels[provider] || [];
        // An empty allow-list means "all" for most providers, so nothing to add.
        // For an OPT-IN provider (OpenRouter, LiteLLM) empty means NONE, so the
        // new default must be added or it is a default that routing rejects:
        // reproduced live 2026-09-17 — "Set default" on an OpenRouter model
        // stored the preference, left the allow-list empty, and the model never
        // appeared in the overlay picker.
        const needsAllow = isOptInModelProvider(provider)
            ? !current.includes(modelId)
            : current.length > 0 && !current.includes(modelId);
        const nextList = needsAllow ? [...current, modelId] : current;

        if (needsAllow) setCloudEnabledModelsState(p => ({ ...p, [provider]: nextList }));
        setPreferredModels(p => ({ ...p, [provider]: modelId }));

        try {
            if (needsAllow) {
                const r = await window.electronAPI?.setCloudEnabledModels?.(provider, nextList);
                if (r && r.success === false) throw new Error(r.error || 'allow-list write failed');
            }
            await window.electronAPI?.setProviderPreferredModel?.(provider as any, modelId);
        } catch (e) {
            // Roll BOTH back — a half-applied merge is worse than no change.
            console.error('Failed to set default model:', e);
            setCloudEnabledModelsState(prevEnabled);
            setPreferredModels(prevPreferred);
            setModelSaveError(p => ({ ...p, [provider]: true }));
            setTimeout(() => setModelSaveError(p => ({ ...p, [provider]: false })), 4000);
        }
    };

    /**
     * Antigravity's "Set default" promotes a model to the APP's active model,
     * not to a per-provider preferred model.
     *
     * handleSetDefaultModel writes `preferredModels[provider]`, which persists as
     * `<provider>PreferredModel`. That is a dead end here: PreferredModelProvider
     * is gemini|groq|openai|claude|deepseek|nvidia_nim|litellm, StoredCredentials
     * has no antigravityPreferredModel field, and the only reader in the codebase
     * is litellm's. Wiring the button there would move a badge and change nothing —
     * worse than no button.
     *
     * `antigravity:<id>` IS a valid app default: buildAvailableModelOptions emits
     * those ids and the fallback effect above already handles them. So this sets
     * the same state the Active Model select at the top of the panel sets, which
     * is also why the two now agree on screen.
     *
     * Keeps handleSetDefaultModel's invariant — the default is ALWAYS allow-listed,
     * or the picker would refuse to show the model the app defaults to — and the
     * same ordering: allow-list first, because "allow-listed but not default" is a
     * coherent resting state and "default but not allow-listed" is the one being
     * abolished.
     */
    const handleSetAntigravityDefault = async (modelId: string) => {
        const prevEnabled = cloudEnabledModels;
        const prevDefault = defaultModel;
        const current = cloudEnabledModels['antigravity'] || [];
        // An empty allow-list already means "all", so there is nothing to add.
        const needsAllow = current.length > 0 && !current.includes(modelId);
        const nextList = needsAllow ? [...current, modelId] : current;

        if (needsAllow) setCloudEnabledModelsState(p => ({ ...p, antigravity: nextList }));
        setDefaultModel(modelId);

        try {
            if (needsAllow) {
                const r = await window.electronAPI?.setCloudEnabledModels?.('antigravity', nextList);
                if (r && r.success === false) throw new Error(r.error || 'allow-list write failed');
            }
            // @ts-ignore - persist as default + update runtime + broadcast
            await window.electronAPI?.setDefaultModel(modelId);
        } catch (e) {
            console.error('Failed to set Antigravity default model:', e);
            setCloudEnabledModelsState(prevEnabled);
            setDefaultModel(prevDefault);
            setModelSaveError(p => ({ ...p, antigravity: true }));
            setTimeout(() => setModelSaveError(p => ({ ...p, antigravity: false })), 4000);
        }
    };

    const handleResetModels = async (provider: string) => {
        const prev = cloudEnabledModels;
        setCloudEnabledModelsState(p => ({ ...p, [provider]: [] }));
        try {
            const res = await window.electronAPI?.setCloudEnabledModels?.(provider, []);
            if (res && res.success === false) throw new Error(res.error || 'save failed');
        } catch (e) {
            console.error('Failed to reset enabled models:', e);
            setCloudEnabledModelsState(prev);
        }
    };

    // Explicit re-discovery. `get-available-litellm-models` now answers from a
    // persisted cache so opening the model picker never blocks on the proxy;
    // this is how the user picks up models added to the proxy since.
    const handleRefreshLitellmModels = async () => {
        setIsRefreshingLitellm(true);
        try {
            const models = await window.electronAPI?.refreshLiteLLMModels?.();
            setLitellmModels(Array.isArray(models) ? models.filter(Boolean) : []);
        } catch (e) {
            console.error('Failed to refresh LiteLLM models:', e);
        } finally {
            setIsRefreshingLitellm(false);
        }
    };

    // Effect to enforce fast mode disabled if neither Groq key nor Meetingus API is configured.
    // Guard with credentialsLoaded so this never fires during the initial async load phase
    // (when hasStoredKey is still empty and canUseFastMode is incorrectly false).
    useEffect(() => {
        if (!credentialsLoaded) return;
        if (!canUseFastMode && fastResponseMode) {
            setFastResponseMode(false);
            localStorage.setItem('meetingus_groq_fast_text', 'false');
            // @ts-ignore
            window.electronAPI?.setGroqFastTextMode(false);
        }
    }, [credentialsLoaded, canUseFastMode, fastResponseMode]);

    // Poll for Ollama status every 3 seconds requesting smart start on mount
    useEffect(() => {
        // Immediate "Smart Start" check
        ensureOllamaStartup();

        // Background polling for maintenance
        const interval = setInterval(() => {
            checkOllama(false);
        }, 3000);
        return () => clearInterval(interval);
    }, []);

    // Wire up Codex OAuth IPC events. The main process emits these as
    // login progresses (or fails, or refreshes in the background) and
    // we mirror the state into the React tree. Each subscription
    // returns an unsubscribe function; clean up on unmount.
    useEffect(() => {
        const api = window.electronAPI as any;
        const unsubs: Array<() => void> = [];
        try {
            if (api?.onCodexLoginComplete) {
                unsubs.push(api.onCodexLoginComplete((info: any) => {
                    setCodexOauthInProgress(false);
                    setCodexOauthStatus(prev => ({ ...prev, signedIn: true, source: 'meetingus', email: info?.email || prev.email }));
                    setCodexAuthStatus('success');
                    setCodexAuthMessage(`${t('Signed in to ChatGPT')}${info?.email ? ` ${t('as')} ${info.email}` : ''}.`);
                    // Auto-enable codex now that we're signed in.
                    setCodexCliConfig(prev => {
                        const next = { ...prev, enabled: true };
                        window.electronAPI?.setCodexCliConfig?.(next);
                        return next;
                    });
                    window.electronAPI?.getCodexCliModels?.().then((catalog) => {
                        if (catalog) setCodexModelCatalog(catalog);
                    }).catch(() => {});
                }));
            }
            if (api?.onCodexLoginFailed) {
                unsubs.push(api.onCodexLoginFailed((info: any) => {
                    setCodexOauthInProgress(false);
                    setCodexAuthStatus('error');
                    setCodexAuthMessage(info?.message || t('Codex sign-in failed.'));
                }));
            }
            if (api?.onCodexSignedOut) {
                unsubs.push(api.onCodexSignedOut(() => {
                    setCodexOauthStatus({ signedIn: false });
                    setCodexAuthStatus('idle');
                    setCodexAuthMessage(t('Signed out of ChatGPT.'));
                    // A valid `codex login` session keeps Codex usable after
                    // signing out of Meetingus's own — re-read so the card says so
                    // instead of showing a sign-out that did not take effect.
                    readCodexSignInStatus().then(status => { if (status) setCodexOauthStatus(status); });
                }));
            }
            if (api?.onCodexTokensRefreshed) {
                unsubs.push(api.onCodexTokensRefreshed((info: any) => {
                    setCodexOauthStatus(prev => ({ ...prev, expiresAt: info?.expiresAt || prev.expiresAt }));
                }));
            }
        } catch { /* subscriptions are best-effort */ }
        return () => { for (const u of unsubs) try { u(); } catch { /* noop */ } };
    }, []);

    // Load Screen Understanding (vision routing) settings
    useEffect(() => {
        window.electronAPI?.getScreenUnderstandingMode?.().then(setScreenUnderstandingMode as any).catch(() => { });
        (window.electronAPI as any)?.getTechnicalInterviewVisionFirst?.()
            .then(setTechnicalInterviewVisionFirst)
            .catch(() => {
                // Fallback to deprecated alias if the renderer is talking to an older main process.
                window.electronAPI?.getTechnicalInterviewDirectVision?.().then(setTechnicalInterviewVisionFirst).catch(() => { });
            });
    }, []);

    useEffect(() => {
        const api: any = window.electronAPI;
        if (!api?.onScreenUnderstandingModeChanged) return;
        const unsubscribe = api.onScreenUnderstandingModeChanged(setScreenUnderstandingMode);
        return () => unsubscribe?.();
    }, []);

    useEffect(() => {
        const api: any = window.electronAPI;
        const handler = (enabled: boolean) => setTechnicalInterviewVisionFirst(enabled);
        const unsub1 = api?.onTechnicalInterviewVisionFirstChanged?.(handler);
        const unsub2 = api?.onTechnicalInterviewDirectVisionChanged?.(handler);
        return () => {
            unsub1?.();
            unsub2?.();
        };
    }, []);

    // Load Cloud Provider Data Scopes and subscribe to cross-window changes
    useEffect(() => {
        window.electronAPI?.getProviderDataScopes?.().then(setProviderDataScopes).catch(() => { });
    }, []);

    useEffect(() => {
        if (window.electronAPI?.onProviderDataScopesChanged) {
            const unsubscribe = window.electronAPI.onProviderDataScopesChanged(setProviderDataScopes);
            return () => unsubscribe();
        }
    }, []);

    const ensureOllamaStartup = async () => {
        setOllamaStatus('checking');
        try {
            // electronAPI.ensureOllamaRunning, NOT a generic `invoke`.
            //
            // This called `window.electronAPI?.invoke?.('ensure-ollama-running')`
            // behind a @ts-ignore, and this preload exposes NO generic `invoke`
            // (the only passthrough, e2eInvoke, is undefined unless
            // MEETINGUS_E2E=1). So the optional call short-circuited, `result`
            // was always undefined, and the branch below reported 'not-found'
            // WITHOUT EVER TRYING TO START THE DAEMON. The @ts-ignore is what
            // let it typecheck.
            const result = await window.electronAPI?.ensureOllamaRunning?.();
            if (result && result.success) {
                // It's running (or just started), now fetch models
                checkOllama(true);
            } else {
                setOllamaStatus('not-found');
            }
        } catch (e) {
            console.warn("Ollama ensure startup failed:", e);
            setOllamaStatus('not-found');
        }
    };

    // The poll below runs every 3s and each pass makes real HTTP calls to the
    // Ollama daemon. Without a guard, a slow daemon lets passes stack up.
    const checkOllamaInFlight = useRef(false);

    const checkOllama = async (_isInitial = true) => {
        // Don't override 'checking' if we are already in smart-start mode
        // if (isInitial) setOllamaStatus('checking');
        if (checkOllamaInFlight.current) return;
        checkOllamaInFlight.current = true;
        try {
            await checkOllamaInner();
        } finally {
            checkOllamaInFlight.current = false;
        }
    };

    const checkOllamaInner = async () => {

        // Refreshed OUTSIDE the models try/catch on purpose. "Ollama has models
        // installed" and "a denied scope would actually be served locally" are
        // different questions — the gate also requires Ollama to be the SELECTED
        // provider, which the user can change from this very screen. If this rode
        // along inside the block below, a getAvailableOllamaModels() throw (Ollama
        // stopped mid-session) would skip it and leave the Privacy card showing a
        // stale "On-device" for content that is now being dropped. Fail closed.
        try {
            const st = await window.electronAPI?.getLocalFallbackStatus?.();
            setLocalFallback({ text: Boolean(st?.text), vision: Boolean(st?.vision) });
        } catch { setLocalFallback({ text: false, vision: false }); }

        try {
            // @ts-ignore
            const models = await window.electronAPI?.getAvailableOllamaModels?.();
            const usable = Array.isArray(models) ? models : [];
            setOllamaModels(usable);

            if (usable.length > 0) {
                setOllamaStatus('detected');
            } else {
                // An empty list is NOT proof the daemon is missing. This handler
                // answers with generation-capable models, and Meetingus itself
                // pulls nomic-embed-text for retrieval — so a perfectly healthy
                // Ollama holding only that embedder lands here. Reporting "Not
                // found" would offer Auto-Fix, whose force-restart path can
                // `kill -9` an app-managed daemon that is working fine.
                // Ask the daemon directly instead; 'detected' with an empty list
                // already has its own copy ("running but no models found").
                let reachable = false;
                try { reachable = Boolean(await window.electronAPI?.isOllamaReachable?.()); } catch { /* treated as unreachable */ }
                if (reachable) {
                    setOllamaStatus('detected');
                } else if (ollamaStatus !== 'detected') {
                    // Only set not-found if we haven't detected it yet
                    setOllamaStatus('not-found');
                }
            }
        } catch (e) {
            // console.warn(`Ollama check failed:`, e);
            if (ollamaStatus !== 'detected') {
                setOllamaStatus('not-found');
            }
        }
    };

    const handleFixOllama = async () => {
        setOllamaStatus('fixing');
        try {
            // Same defect: forceRestartOllama IS bridged, but reaching it
            // through the nonexistent generic `invoke` silently did nothing.
            const result = await window.electronAPI?.forceRestartOllama?.();
            if (result && result.success) {
                setOllamaRestarted(true);
                // Wait for server to be ready
                setTimeout(() => checkOllama(false), 2000);
            } else {
                setOllamaStatus('not-found');
            }
        } catch (e) {
            console.error("Fix failed", e);
            setOllamaStatus('not-found');
        }
    };

    const saveCodexCliConfig = async (next = codexCliConfig) => {
        const normalized = { ...next, enabled: next.enabled === true, timeoutMs: Number(next.timeoutMs) || 60000 };
        setCodexCliConfig(normalized);
        const result = await window.electronAPI?.setCodexCliConfig?.(normalized);
        if (result?.config) setCodexCliConfig(result.config as typeof codexCliConfig);
        return result;
    };

    // "Set default" in the Codex model list is the Model dropdown it replaced: it
    // moves the Codex default (codexCliConfig.model), which the bare Codex entry,
    // structured calls and the Auto fast ladder run. Like every card's, it also
    // allow-lists the model, or it would be a default the picker hides.
    const handleSetCodexDefault = async (selectorId: string) => {
        const model = selectorId.slice(`${CODEX_CLI_MODEL.id}:`.length);
        const prevEnabled = cloudEnabledModels;
        const prevConfig = codexCliConfig;
        const current = cloudEnabledModels['codex-cli'] || [];
        // An empty allow-list already means "all", so there is nothing to add.
        const needsAllow = current.length > 0 && !current.includes(selectorId);
        const nextList = needsAllow ? [...current, selectorId] : current;

        if (needsAllow) setCloudEnabledModelsState(p => ({ ...p, 'codex-cli': nextList }));
        try {
            if (needsAllow) {
                const r = await window.electronAPI?.setCloudEnabledModels?.('codex-cli', nextList);
                if (r && r.success === false) throw new Error(r.error || 'allow-list write failed');
            }
            const saved = await saveCodexCliConfig({ ...codexCliConfig, model });
            if (!saved?.success) throw new Error(saved?.error || 'Codex config write failed');
        } catch (e) {
            console.error('Failed to set Codex default model:', e);
            setCloudEnabledModelsState(prevEnabled);
            setCodexCliConfig(prevConfig);
            setModelSaveError(p => ({ ...p, 'codex-cli': true }));
            setTimeout(() => setModelSaveError(p => ({ ...p, 'codex-cli': false })), 4000);
        }
    };

    // Re-reads the Codex catalogue (main asks the backend live when signed in,
    // else reads the CLI's models cache), picking up models added since Settings opened.
    const handleRefreshCodexModels = async () => {
        setCodexModelsRefreshing(true);
        try {
            const catalog = await window.electronAPI?.getCodexCliModels?.();
            if (catalog) setCodexModelCatalog(catalog);
        } catch (e) {
            console.error('Failed to refresh Codex models:', e);
        } finally {
            setCodexModelsRefreshing(false);
        }
    };

    const handleTestCodexCli = async () => {
        setCodexCliStatus('testing');
        setCodexCliError('');
        try {
            const saveResult = await saveCodexCliConfig();
            const configToTest = saveResult?.config || codexCliConfig;
            const result = await window.electronAPI?.testCodexCli?.(configToTest);
            if (result?.success) {
                // If the main process auto-detected an install, reflect the
                // resolved path in the form so the user sees what got picked.
                if (result.config) setCodexCliConfig(result.config as typeof codexCliConfig);
                setCodexCliStatus('success');
                setTimeout(() => setCodexCliStatus('idle'), 3000);
            } else {
                setCodexCliStatus('error');
                setCodexCliError(result?.error || t('Codex CLI test failed'));
            }
        } catch (e: any) {
            setCodexCliStatus('error');
            setCodexCliError(e.message || t('Codex CLI test failed'));
        }
    };

    const handleCodexAuthAction = async (action: 'status' | 'logout' | 'login' | 'doctor') => {
        setCodexAuthAction(action);
        setCodexAuthStatus('idle');
        setCodexAuthMessage('');
        try {
            const saveResult = await saveCodexCliConfig();
            const configToUse = saveResult?.config || codexCliConfig;
            const api = window.electronAPI as any;
            // The new OAuth flow uses dedicated IPCs: codexStartLogin opens
            // the system browser and resolves when the callback fires.
            // For 'login' we kick that off and let the IPC events drive
            // the UI; the other actions still go through the legacy
            // wrappers (which are now OAuth-aware).
            if (action === 'login' && api?.codexStartLogin) {
                setCodexOauthInProgress(true);
                setCodexAuthMessage(t('Opening browser — complete sign-in there, then return here.'));
                const result = await api.codexStartLogin();
                // The actual UI update happens via the onCodexLoginComplete
                // / onCodexLoginFailed events; this is the success/fail
                // path in case the events miss (e.g. the renderer reloaded
                // mid-flow).
                setCodexOauthInProgress(false);
                if (result?.success) {
                    setCodexAuthStatus('success');
                    setCodexAuthMessage(`${t('Signed in to ChatGPT')}${result.email ? ` ${t('as')} ${result.email}` : ''}.`);
                    setCodexOauthStatus({ signedIn: true, email: result.email, expiresAt: result.expiresAt });
                    window.electronAPI?.getCodexCliModels?.().then((catalog) => {
                        if (catalog) setCodexModelCatalog(catalog);
                    }).catch(() => {});
                } else {
                    setCodexAuthStatus('error');
                    setCodexAuthMessage(result?.error || t('Codex sign-in failed.'));
                }
                return;
            }
            const fn = action === 'status'
                ? api?.codexCliAuthStatus
                : action === 'logout'
                    ? api?.codexCliLogout
                    : action === 'login'
                        ? api?.codexCliLogin
                        : api?.codexCliDoctor;
            const result = await fn?.(configToUse);
            if (result?.config) setCodexCliConfig(result.config as typeof codexCliConfig);
            if (result?.success) {
                setCodexAuthStatus('success');
                setCodexAuthMessage(result.output || `Codex ${action} succeeded.`);
                // Sync OAuth status after status/logout IPCs.
                if (action === 'status' || action === 'logout') {
                    const status = await readCodexSignInStatus();
                    if (status) setCodexOauthStatus(status);
                }
            } else {
                setCodexAuthStatus('error');
                const msg = result?.error || result?.output || `Codex ${action} failed.`;
                setCodexAuthMessage(msg);
            }
        } catch (e: any) {
            setCodexAuthStatus('error');
            setCodexAuthMessage(e.message || `Codex ${action} failed.`);
        } finally {
            setCodexAuthAction('idle');
        }
    };

    // Convenience: one-click "Sign in with ChatGPT" — same as clicking
    // the "Login / Reconnect" button, but with a primary-style highlight
    // and the email field prominent when already signed in.
    const handleCodexSignOut = async () => {
        const api = window.electronAPI as any;
        try {
            await api?.codexSignOut?.();
            setCodexOauthStatus({ signedIn: false });
        } catch { /* noop */ }
    };

    const handleCodexRefresh = async () => {
        const api = window.electronAPI as any;
        setCodexAuthMessage(t('Refreshing tokens…'));
        try {
            const result = await api?.codexRefreshTokens?.();
            if (result?.success) {
                setCodexAuthStatus('success');
                setCodexAuthMessage(t('Tokens refreshed.'));
                setCodexOauthStatus(prev => ({ ...prev, expiresAt: result.expiresAt, email: result.email || prev.email }));
            } else {
                setCodexAuthStatus('error');
                setCodexAuthMessage(result?.error || t('Refresh failed.'));
            }
        } catch (e: any) {
            setCodexAuthStatus('error');
            setCodexAuthMessage(e?.message || t('Refresh failed.'));
        }
    };

    const handleSaveKey = async (provider: string, key: string, setter: (val: string) => void) => {
        if (!key.trim()) return;
        setSavingStatus(prev => ({ ...prev, [provider]: true }));
        setKeyWriteError(prev => ({ ...prev, [provider]: '' }));
        try {
            let result;
            // @ts-ignore
            if (provider === 'gemini') result = await window.electronAPI.setGeminiApiKey(key);
            // @ts-ignore
            if (provider === 'groq') result = await window.electronAPI.setGroqApiKey(key);
            // @ts-ignore
            if (provider === 'openai') result = await window.electronAPI.setOpenaiApiKey(key);
            // @ts-ignore
            if (provider === 'claude') result = await window.electronAPI.setClaudeApiKey(key);
            // @ts-ignore
            if (provider === 'deepseek') result = await window.electronAPI.setDeepseekApiKey(key);
            if (provider === 'minimax') result = await window.electronAPI.setMinimaxApiKey(key);
            if (provider === 'vercel') result = await window.electronAPI.setVercelApiKey(key);
            if (provider === 'nvidia_nim') result = await window.electronAPI.setNvidiaNimApiKey(key);
            if (provider === 'openrouter') result = await window.electronAPI.setOpenrouterApiKey(key);
            if (provider === 'opencode') {
                result = await window.electronAPI.setOpencodeApiKey(key);
                // The save also fetches the catalogue; adopt it here rather than
                // paying a second round-trip (and so the model list is populated
                // the moment the key lands).
                const saved = result as { models?: string[] };
                if (Array.isArray(saved?.models)) setOpencodeModels(saved.models);
            }

            if (result && result.success) {
                // The save may have just switched OpenRouter reranking on; the
                // credentials broadcast does not fire when the same key is saved
                // again, so re-read here rather than rely on it.
                if (provider === 'openrouter') void refreshOpenrouterRetrievalCoupling();
                setSavedStatus(prev => ({ ...prev, [provider]: true }));
                setHasStoredKey(prev => ({ ...prev, [provider]: true }));
                setter('');
                setTimeout(() => setSavedStatus(prev => ({ ...prev, [provider]: false })), 2000);
            } else if (result && (result as { success?: boolean }).success === false) {
                // Keep the typed key in the field: nothing was stored, so clearing
                // it would throw away the only copy.
                setKeyWriteError(prev => ({ ...prev, [provider]: keyWriteFailureText(result as any, 'save') }));
            }
        } catch (e) {
            console.error(`Failed to save ${provider} key:`, e);
        } finally {
            setSavingStatus(prev => ({ ...prev, [provider]: false }));
        }
    };

    // 9Router takes the same three fields as LiteLLM for the same reason: it is a
    // user-supplied endpoint, not a vendor key.
    const handleSaveNinerouter = async () => {
        const url = ninerouterBaseURL.trim();
        if (!url) return;
        setSavingStatus(prev => ({ ...prev, ninerouter: true }));
        try {
            const parsedMax = parseInt(ninerouterMaxTokens, 10);
            const result = await window.electronAPI.setNinerouterConfig({
                apiKey: ninerouterApiKey.trim(),
                baseURL: url,
                maxTokens: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : undefined,
                thinking: ninerouterThinking || undefined,
            });
            if (result && result.success) {
                setSavedStatus(prev => ({ ...prev, ninerouter: true }));
                setHasStoredKey(prev => ({ ...prev, ninerouter: true }));
                setNinerouterApiKey('');
                window.electronAPI?.getAvailableNinerouterModels?.()
                    .then((models) => setNinerouterModels(Array.isArray(models) ? models.filter(Boolean) : []))
                    .catch(() => setNinerouterModels([]));
                setTimeout(() => setSavedStatus(prev => ({ ...prev, ninerouter: false })), 2000);
            }
        } catch (e) {
            console.error('Failed to save 9Router config:', e);
        } finally {
            setSavingStatus(prev => ({ ...prev, ninerouter: false }));
        }
    };

    /**
     * Test Connection.
     *
     * Deliberately tests what the user typed, not what is stored, so pressing it
     * before Save answers for the config in front of them. The probe POSTs — a
     * GET-based test would go green on an instance whose work routes reject the
     * key, because on 9Router every GET answers openly and every POST does not.
     */
    const handleTestNinerouter = async () => {
        setNinerouterTest({ testing: true });
        try {
            const r = await window.electronAPI?.testNinerouterConnection?.({
                apiKey: ninerouterApiKey.trim(),
                baseURL: ninerouterBaseURL.trim(),
            });
            setNinerouterTest({
                testing: false,
                ok: !!r?.ok,
                message: r?.ok ? t('9Router answered. The key works.') : (r?.error || t('Connection test failed.')),
            });
        } catch (e: any) {
            setNinerouterTest({ testing: false, ok: false, message: e?.message || t('Connection test failed.') });
        }
    };

    const handleRefreshNinerouterModels = async () => {
        setIsRefreshingNinerouter(true);
        try {
            const models = await window.electronAPI?.refreshNinerouterModels?.();
            setNinerouterModels(Array.isArray(models) ? models.filter(Boolean) : []);
        } catch (e) {
            console.error('Failed to refresh 9Router models:', e);
        } finally {
            setIsRefreshingNinerouter(false);
        }
    };

    const handleRemoveNinerouter = () => setPendingConfirm({ kind: 'ninerouter' });

    const performRemoveNinerouter = async () => {
        try {
            const result = await window.electronAPI.setNinerouterConfig({ apiKey: '', baseURL: '' });
            if (result && result.success) {
                setHasStoredKey(prev => ({ ...prev, ninerouter: false }));
                setNinerouterBaseURL('');
                setNinerouterApiKey('');
                setNinerouterMaxTokens('');
                setNinerouterThinking('');
                setNinerouterModelMeta({});
                setNinerouterModels([]);
                setNinerouterTest({ testing: false });
                // Main already dropped ninerouterPreferredModel with the rest of the
                // config; mirror it so re-configuring the same instance in this
                // session doesn't show a star pointing at the old catalogue.
                setPreferredModels(prev => {
                    const { ninerouter: _removed, ...rest } = prev;
                    return rest;
                });
            }
        } catch (e) {
            console.error('Failed to remove 9Router config:', e);
        }
    };

    // LiteLLM needs three fields (baseURL + optional key + optional max-tokens),
    // so it can't use the single-key ProviderCard contract. baseURL is required
    // to enable the proxy; maxTokens empty → backend default (8192).
    const handleSaveLitellm = async () => {
        const url = litellmBaseURL.trim();
        if (!url) return;
        setSavingStatus(prev => ({ ...prev, litellm: true }));
        try {
            const parsedMax = parseInt(litellmMaxTokens, 10);
            const result = await window.electronAPI.setLitellmConfig({
                apiKey: litellmApiKey.trim(),
                baseURL: url,
                maxTokens: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : undefined,
            });
            if (result && result.success) {
                setSavedStatus(prev => ({ ...prev, litellm: true }));
                setHasStoredKey(prev => ({ ...prev, litellm: true }));
                setLitellmApiKey('');
                window.electronAPI?.getAvailableLiteLLMModels?.()
                    .then((models) => setLitellmModels(Array.isArray(models) ? models.filter(Boolean) : []))
                    .catch(() => setLitellmModels([]));
                setTimeout(() => setSavedStatus(prev => ({ ...prev, litellm: false })), 2000);
            }
        } catch (e) {
            console.error('Failed to save LiteLLM config:', e);
        } finally {
            setSavingStatus(prev => ({ ...prev, litellm: false }));
        }
    };

    // Destructive actions below are gated by <ConfirmDialog>, never by native
    // confirm(): on Windows the native modal leaves Chromium's input-focus and
    // pointer-event subsystem wedged after it closes, so inputs and Save buttons
    // stay dead until the window loses and regains focus.
    const handleRemoveLitellm = () => setPendingConfirm({ kind: 'litellm' });

    const performRemoveLitellm = async () => {
        try {
            const result = await window.electronAPI.setLitellmConfig({ apiKey: '', baseURL: '' });
            if (result && result.success) {
                setHasStoredKey(prev => ({ ...prev, litellm: false }));
                setLitellmBaseURL('');
                setLitellmApiKey('');
                setLitellmMaxTokens('');
                setLitellmModels([]);
                // Main already dropped litellmPreferredModel with the rest of the
                // config; mirror it here so a re-configure of the same proxy in this
                // same session doesn't show a star pointing at the old catalogue.
                setPreferredModels(prev => {
                    const { litellm: _removed, ...rest } = prev;
                    return rest;
                });
            }
        } catch (e) {
            console.error('Failed to remove LiteLLM config:', e);
        }
    };


    const handleRemoveKey = async (provider: string, setter: (val: string) => void) => {
        // Read the coupling FRESH before the dialog renders its copy, so the
        // warning reflects what removing the key will actually do right now.
        // Bounded: a slow status read must not make the trash button feel dead,
        // so after 1s the dialog opens on the last known value.
        if (provider === 'openrouter') {
            await Promise.race([
                refreshOpenrouterRetrievalCoupling(),
                new Promise(resolve => setTimeout(resolve, 1000)),
            ]);
        }
        setPendingConfirm({ kind: 'providerKey', provider, setter });
    };

    const performRemoveKey = async (provider: string, setter: (val: string) => void) => {
        setKeyWriteError(prev => ({ ...prev, [provider]: '' }));
        try {
            let result;
            // @ts-ignore
            if (provider === 'gemini') result = await window.electronAPI.setGeminiApiKey('');
            // @ts-ignore
            if (provider === 'groq') result = await window.electronAPI.setGroqApiKey('');
            // @ts-ignore
            if (provider === 'openai') result = await window.electronAPI.setOpenaiApiKey('');
            // @ts-ignore
            if (provider === 'claude') result = await window.electronAPI.setClaudeApiKey('');
            // @ts-ignore
            if (provider === 'deepseek') result = await window.electronAPI.setDeepseekApiKey('');
            if (provider === 'minimax') result = await window.electronAPI.setMinimaxApiKey('');
            if (provider === 'vercel') result = await window.electronAPI.setVercelApiKey('');
            if (provider === 'nvidia_nim') result = await window.electronAPI.setNvidiaNimApiKey('');
            if (provider === 'openrouter') result = await window.electronAPI.setOpenrouterApiKey('');

            if (provider === 'opencode') {
                result = await window.electronAPI.setOpencodeApiKey('');
                // Clearing the key clears the catalogue main-side; mirror it
                // here so the card cannot keep rendering models it no longer has.
                setOpencodeModels([]);
            }

            if (result && result.success) {
                setHasStoredKey(prev => ({ ...prev, [provider]: false }));
                setter('');
                // NVIDIA's one key backs speech recognition too, so the main
                // process may have switched the speech provider off. The Audio
                // tab re-reads on the credentials-changed broadcast and will
                // show it as off; this only records WHY in the log.
                if (provider === 'nvidia_nim' && (result as { sttProviderCleared?: boolean }).sttProviderCleared) {
                    console.log('[Settings] NVIDIA key removed — speech recognition switched off (it shared this key)');
                }
                // Same shape, one layer deeper: the OpenRouter key also backs
                // embeddings and reranking, and clearing it reverts an OpenRouter
                // reranker to local. The Intelligence tab re-reads on the
                // credentials-changed broadcast; this records WHY and clears the
                // local flag so a re-opened dialog does not repeat a stale warning.
                if (provider === 'openrouter' && (result as { retrievalDeactivated?: boolean }).retrievalDeactivated) {
                    openrouterBacksRetrievalRef.current = false;
                    setOpenrouterBacksRetrieval(false);
                    console.log('[Settings] OpenRouter key removed — embeddings/reranking that used it were switched off');
                }
            } else if (result && (result as { success?: boolean }).success === false) {
                // The key is still stored; say so instead of leaving a trash
                // button that silently did nothing.
                setKeyWriteError(prev => ({ ...prev, [provider]: keyWriteFailureText(result as any, 'remove') }));
            }
        } catch (e) {
            console.error(`Failed to remove ${provider} key:`, e);
        }
    };

    const handleTestConnection = async (provider: string, key: string) => {
        // Allow testing if key is provided OR if we have a stored key
        if (!key.trim() && !hasStoredKey[provider]) {
            return;
        }
        setTestStatus(prev => ({ ...prev, [provider]: 'testing' }));
        setTestError(prev => ({ ...prev, [provider]: '' }));

        try {
            // @ts-ignore
            const result = await window.electronAPI.testLlmConnection(provider, key);
            if (result.success) {
                setTestStatus(prev => ({ ...prev, [provider]: 'success' }));
                setTimeout(() => setTestStatus(prev => ({ ...prev, [provider]: 'idle' })), 3000);
            } else {
                setTestStatus(prev => ({ ...prev, [provider]: 'error' }));
                setTestError(prev => ({ ...prev, [provider]: result.error || t('Connection failed') }));
            }
        } catch (e: any) {
            setTestStatus(prev => ({ ...prev, [provider]: 'error' }));
            setTestError(prev => ({ ...prev, [provider]: e.message || t('Connection failed') }));
        }
    };

    // --- Custom Provider Handlers ---

    const handleEditProvider = (provider: CustomProvider) => {
        setEditingProvider(provider);
        setCustomName(provider.name);
        setCustomCurl(provider.curlCommand);
        setCustomResponsePath(provider.responsePath || '');
        setCustomVision(provider.multimodal === true ? 'on' : provider.multimodal === false ? 'off' : 'auto');
        setIsEditingCustom(true);
        setCurlError(null);
    };

    const handleNewProvider = () => {
        setEditingProvider(null);
        setCustomName('');
        setCustomCurl('');
        setCustomResponsePath('');
        setCustomVision('auto');
        setIsEditingCustom(true);
        setCurlError(null);
    };

    const handleSaveCustom = async () => {
        setCurlError(null);
        if (!customName.trim()) {
            setCurlError(t("Provider Name is required."));
            return;
        }

        const validation = validateCurl(customCurl);
        if (!validation.isValid) {
            setCurlError(validation.message || t("Invalid cURL command."));
            return;
        }

        const newProvider: CustomProvider = {
            id: editingProvider ? editingProvider.id : crypto.randomUUID(),
            name: customName,
            curlCommand: customCurl,
            responsePath: customResponsePath,
            // 'auto' → omit the flag so the backend auto-detects from the template.
            ...(customVision === 'on' ? { multimodal: true } : customVision === 'off' ? { multimodal: false } : {}),
        };

        try {
            // @ts-ignore
            const result = await window.electronAPI.saveCustomProvider(newProvider);
            if (result.success) {
                // Refresh list
                // @ts-ignore
                const updated = await window.electronAPI.getCustomProviders();
                setCustomProviders(updated);
                setIsEditingCustom(false);
            } else {
                setCurlError(result.error ?? null);
            }
        } catch (e: any) {
            setCurlError(e.message);
        }
    };

    const handleDeleteCustom = (id: string) => setPendingConfirm({ kind: 'customProvider', id });

    const performDeleteCustom = async (id: string) => {
        try {
            // @ts-ignore
            const result = await window.electronAPI.deleteCustomProvider(id);
            if (result.success) {
                // @ts-ignore
                const updated = await window.electronAPI.getCustomProviders();
                setCustomProviders(updated);
            }
        } catch (e) {
            console.error("Failed to delete provider:", e);
        }
    };

    // Copy + action for whatever destructive request is currently pending.
    // Returning null keeps the dialog unmounted when nothing is pending.
    const confirmCopy = (() => {
        if (!pendingConfirm) return null;
        switch (pendingConfirm.kind) {
            case 'ninerouter':
                return {
                    title: t('Remove 9Router configuration?'),
                    description: t('The base URL, API key and token limit will be cleared. Discovered models will no longer appear in the model picker.'),
                    confirmLabel: t('Remove'),
                };
            case 'litellm':
                return {
                    title: t('Remove LiteLLM proxy configuration?'),
                    description: t('The proxy URL, virtual key, and token limit will be cleared. Discovered models will no longer appear in the model picker.'),
                    confirmLabel: t('Remove'),
                };
            case 'providerKey': {
                // NVIDIA issues ONE key for both chat and speech, so removing it
                // here also disables speech recognition if that is what it is
                // running on. Said before the click, not discovered afterwards.
                const alsoDisablesSpeech =
                    pendingConfirm.provider === 'nvidia_nim' && activeSttProvider === 'nvidia_nim';
                // OpenRouter issues ONE key for chat, embeddings AND reranking.
                // Removing it here reverts an OpenRouter reranker to the local
                // model and leaves an OpenRouter embedding space with no
                // credential — a silently degraded corpus if it is not said here.
                const alsoDisablesRetrieval =
                    pendingConfirm.provider === 'openrouter' && openrouterBacksRetrieval;
                return {
                    title: `${t('Remove the')} ${pendingConfirm.provider} ${t('API key?')}`,
                    description: alsoDisablesSpeech
                        ? t('The stored key is deleted. Speech recognition uses this same key, so it will be switched off too — you will need to pick another speech provider under Audio.')
                        : alsoDisablesRetrieval
                            ? t('The stored key is deleted. Embeddings and reranking use this same key, so they will fall back to the local models — you can pick another provider under Intelligence.')
                            : t('The stored key is deleted. You will need to paste it again to re-enable this provider.'),
                    confirmLabel: t('Remove key'),
                };
            }
            case 'customProvider':
                return {
                    title: t('Delete this custom provider?'),
                    description: t('Its endpoint, cURL template, and response path are deleted. This cannot be undone.'),
                    confirmLabel: t('Delete'),
                };
        }
    })();

    const runPendingConfirm = async () => {
        if (!pendingConfirm || confirmBusy) return;
        setConfirmBusy(true);
        try {
            switch (pendingConfirm.kind) {
                case 'litellm':
                    await performRemoveLitellm();
                    break;
                case 'ninerouter':
                    await performRemoveNinerouter();
                    break;
                case 'providerKey':
                    await performRemoveKey(pendingConfirm.provider, pendingConfirm.setter);
                    break;
                case 'customProvider':
                    await performDeleteCustom(pendingConfirm.id);
                    break;
            }
        } finally {
            // Always close, even if the action threw — the individual perform*
            // helpers already log and swallow their own failures.
            setConfirmBusy(false);
            setPendingConfirm(null);
        }
    };

    const cloudProviderOptions = [
        ...CLOUD_PROVIDERS.map(({ id, name }) => ({
            id,
            label: name,
            icon: <ProviderMark provider={id} name={name} className="h-5 w-5" />,
        })),
        {
            id: 'antigravity',
            label: 'Google Antigravity',
            icon: <ProviderMark provider="antigravity" name="Google Antigravity" className="h-5 w-5" />,
        },
        {
            id: 'codex-cli',
            label: 'OpenAI Codex',
            icon: <ProviderMark provider="codex" name="OpenAI Codex" className="h-5 w-5" />,
        },
    ];
    const selectedCloud = CLOUD_PROVIDERS.find((provider) => provider.id === selectedCloudProvider);
    const selectedKeyField = selectedCloud ? keyFields[selectedCloud.id] : null;
    const hasPlanKey = !!hasStoredKey.meetingus;
    const planAiOn = hasPlanKey && !disabledProviders.includes('meetingus');
    const fastModeWarning = canUseFastMode && fastResponseMode && !fastModeAppliesToActiveModel
        ? (defaultModel.startsWith('antigravity:') || defaultModel.startsWith('ollama-')
            ? t('Not applied while the Active Model is a local or Antigravity model.')
            : hasFastModelPick
                ? t('Your Background Model is not available.')
                : activeIsSelfHosted
                    ? t('Pick a Background Model to use another endpoint.')
                    : !hasAutoCandidate
                        ? t('Fast Response Mode uses switched-off providers.')
                        : t('Pick a Background Model to use Fast Response Mode.'))
        : '';

    return (
        <div className="space-y-5 pb-4">
            <div>
                <h3 className="settings-heading text-text-primary mb-1">{t('AI Providers')}</h3>
                <p className="text-xs text-text-secondary">{t('Choose a default model and connect providers.')}</p>
            </div>

            <LightweightEmbeddingNotice onOpenEmbeddings={onNavigate ? () => onNavigate('embedding') : undefined} />
            <AmbiguousStoresCard />
            {confirmCopy && (
                <ConfirmDialog
                    open
                    onOpenChange={(next) => { if (!next) setPendingConfirm(null); }}
                    title={confirmCopy.title}
                    description={confirmCopy.description}
                    confirmLabel={confirmCopy.confirmLabel}
                    busy={confirmBusy}
                    onConfirm={runPendingConfirm}
                />
            )}

            <Card className="meetingus-settings-card">
                <div className="meetingus-settings-row-main meetingus-settings-choice-row">
                    <h4 className="settings-title text-text-primary" title={t('Applies to new chats instantly.')}>
                        {t('Active Model')}
                    </h4>
                    <MeetingSelect
                        ariaLabel={t('Active Model')}
                        value={defaultModel}
                        className="meetingus-settings-select meetingus-settings-select--wide"
                        options={buildAvailableModelOptions().map(({ id, name }) => ({ id, label: name }))}
                        onChange={(val) => {
                            setDefaultModel(val);
                            window.electronAPI?.setDefaultModel?.(val).catch(console.error);
                        }}
                    />
                </div>

                <div className="meetingus-settings-row-main meetingus-settings-choice-row">
                    <div className="min-w-0">
                        <h4 className="settings-title text-text-primary" title={t("Auto Answer's checks, quick decisions and Fast Response Mode.")}>
                            {t('Background Model')}
                        </h4>
                        {!isKnownFastModel(fastModel) && (
                            <p className="mt-0.5 text-xs text-amber-400">
                                {t('Large models make Auto Answer slower. Pick a small tier for the best results.')}
                            </p>
                        )}
                    </div>
                    <MeetingSelect
                        ariaLabel={t('Background Model')}
                        value={fastModel}
                        className="meetingus-settings-select meetingus-settings-select--wide"
                        options={buildFastModelOptions().map(({ id, name }) => ({ id, label: name }))}
                        onChange={async (val) => {
                            const previous = fastModel;
                            setFastModel(val);
                            try {
                                const res = await window.electronAPI?.setFastModel?.(val === 'auto' ? null : val);
                                if (!res?.success) {
                                    setFastModel(previous);
                                    console.error('[Settings] Fast Model not saved:', res?.error ?? 'unavailable');
                                }
                            } catch (error) {
                                setFastModel(previous);
                                console.error('[Settings] Fast Model not saved:', error);
                            }
                        }}
                    />
                </div>

                <div className="meetingus-settings-row-main meetingus-settings-choice-row">
                    <h4 className="settings-title text-text-primary" title={t('Language for AI suggestions and notes.')}>
                        {t('AI Response Language')}
                    </h4>
                    <MeetingSelect
                        ariaLabel={t('AI Response Language')}
                        value={aiResponseLanguage}
                        className="meetingus-settings-select meetingus-settings-select--wide"
                        onChange={onSelectAiLanguage}
                        options={availableAiLanguages.map(({ code, label }) => ({
                            id: code,
                            label: code === 'auto' ? t('Auto') : label,
                        }))}
                    />
                </div>
            </Card>

            <Card className="meetingus-settings-card">
                <div className="meetingus-settings-row-main">
                    <div className="min-w-0">
                        <h4 className="settings-title text-text-primary" title={t('Sends your input straight to the model, unprocessed.')}>
                            {t('Direct Assist')}
                        </h4>
                        {directAssistError && (
                            <p role="alert" className="mt-0.5 text-xs text-red-400">{directAssistError}</p>
                        )}
                    </div>
                    <MeetingSwitch
                        checked={directAssistEnabled}
                        disabled={directAssistBusy}
                        label={t('Direct Assist')}
                        onChange={async () => {
                            if (directAssistBusy) return;
                            const previous = directAssistEnabled;
                            const next = !previous;
                            setDirectAssistBusy(true);
                            setDirectAssistError('');
                            setDirectAssistEnabled(next);
                            try {
                                const result = await window.electronAPI?.setDirectAssistEnabled?.(next);
                                if (!result?.success) {
                                    setDirectAssistEnabled(previous);
                                    setDirectAssistError(result?.error || t('Could not update Direct Assist.'));
                                }
                            } catch (error) {
                                setDirectAssistEnabled(previous);
                                setDirectAssistError(
                                    error instanceof Error ? error.message : t('Could not update Direct Assist.'),
                                );
                            } finally {
                                setDirectAssistBusy(false);
                            }
                        }}
                    />
                </div>

                <div className="meetingus-settings-row-main">
                    <div className="min-w-0">
                        <h4
                            className="settings-title text-text-primary"
                            title={!canUseFastMode ? fastModeUnavailableNote : (hasFastModelPick ? t('Answers with the Background Model.') : t('Uses the fastest available provider.'))}
                        >
                            {t('Fast Response Mode')}
                        </h4>
                        {(!canUseFastMode || fastModeWarning) && (
                            <p className="mt-0.5 text-xs text-amber-400">
                                {!canUseFastMode ? fastModeUnavailableNote : fastModeWarning}
                            </p>
                        )}
                    </div>
                    <MeetingSwitch
                        checked={fastResponseMode}
                        disabled={!canUseFastMode}
                        label={t('Fast Response Mode')}
                        onChange={async () => {
                            if (!canUseFastMode) return;
                            const next = !fastResponseMode;
                            setFastResponseMode(next);
                            localStorage.setItem('meetingus_groq_fast_text', String(next));
                            await window.electronAPI?.setGroqFastTextMode(next);
                        }}
                    />
                </div>

                <div className="meetingus-settings-row-main">
                    <div className="min-w-0">
                        <h4
                            className="settings-title text-text-primary"
                            title={!hasPlanKey ? t('Add a Meetingus API key to use it.') : t('Answers when your own providers cannot.')}
                        >
                            {t('Meetingus AI as backup')}
                        </h4>
                        {hasPlanKey && !planAiOn && buildAvailableModelOptions().length === 0 && (
                            <p className="mt-0.5 text-xs text-amber-400">
                                {t('No AI is left to answer. Add a provider or turn this back on.')}
                            </p>
                        )}
                    </div>
                    <MeetingSwitch
                        checked={planAiOn}
                        disabled={!hasPlanKey}
                        label={t('Meetingus AI as backup')}
                        onChange={() => handleToggleProvider('meetingus', disabledProviders.includes('meetingus'))}
                    />
                </div>
            </Card>

            <Tabs
                className="w-full"
                variant="secondary"
                selectedKey={activeTab}
                onSelectionChange={(key) => {
                    const next = PROVIDER_TABS.find(({ id }) => id === key);
                    if (next) setActiveTab(next.id);
                }}
            >
                <Tabs.ListContainer>
                    <Tabs.List aria-label={t('Provider groups')}>
                        {PROVIDER_TABS.map(({ id, label, Icon }) => (
                            <Tabs.Tab key={id} id={id} className="gap-2">
                                <Icon size={14} aria-hidden="true" />
                                {t(label)}
                                <Tabs.Indicator />
                            </Tabs.Tab>
                        ))}
                    </Tabs.List>
                </Tabs.ListContainer>
                <Tabs.Panel id={activeTab} className="pt-4">

                    {activeTab === 'cloud' && (
                        <div className="space-y-4">
                            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                                <span className="settings-title text-text-primary">{t('Provider')}</span>
                                <MeetingSelect
                                    ariaLabel={t('Provider')}
                                    value={selectedCloudProvider}
                                    className="meetingus-settings-select meetingus-settings-select--wide"
                                    options={cloudProviderOptions}
                                    onChange={(value) => setSelectedCloudProvider(value as typeof selectedCloudProvider)}
                                />
                            </div>

                            {selectedCloud && selectedKeyField && (
                                <ProviderCard
                                    key={selectedCloud.id}
                                    providerId={selectedCloud.id}
                                    providerName={selectedCloud.name}
                                    keyPlaceholder={selectedCloud.placeholder}
                                    keyUrl={selectedCloud.url}
                                    apiKey={selectedKeyField[0]}
                                    onKeyChange={selectedKeyField[1]}
                                    hasStoredKey={!!hasStoredKey[selectedCloud.id]}
                                    preferredModel={preferredModels[selectedCloud.id]}
                                    isDisabled={disabledProviders.includes(selectedCloud.id)}
                                    onToggleDisabled={(enabled) => handleToggleProvider(selectedCloud.id, enabled)}
                                    selectableModels={effectiveModels(selectedCloud.id)}
                                    enabledModels={cloudEnabledModels[selectedCloud.id]}
                                    onToggleModel={(modelId) => handleToggleModel(selectedCloud.id, modelId)}
                                    onBulkToggleModels={(ids, enable) => handleBulkToggleModels(selectedCloud.id, ids, enable)}
                                    onResetModels={() => handleResetModels(selectedCloud.id)}
                                    onSetDefaultModel={(modelId) => handleSetDefaultModel(selectedCloud.id, modelId)}
                                    hasCatalog={(cloudFetchedModels[selectedCloud.id]?.length ?? 0) > 0}
                                    fetchedAt={cloudFetchedAt[selectedCloud.id]}
                                    modelSaveError={!!modelSaveError[selectedCloud.id]}
                                    onSaveKey={async () => { await handleSaveKey(selectedCloud.id, selectedKeyField[0], selectedKeyField[1]); }}
                                    onRemoveKey={() => handleRemoveKey(selectedCloud.id, selectedKeyField[1])}
                                    onTestConnection={() => handleTestConnection(selectedCloud.id, selectedKeyField[0])}
                                    testStatus={testStatus[selectedCloud.id] || 'idle'}
                                    testError={testError[selectedCloud.id]}
                                    keyWriteError={keyWriteError[selectedCloud.id]}
                                    savingStatus={!!savingStatus[selectedCloud.id]}
                                    savedStatus={!!savedStatus[selectedCloud.id]}
                                    onPreferredModelChange={(model) => setPreferredModels((prev) => ({ ...prev, [selectedCloud.id]: model }))}
                                />
                            )}

                            {selectedCloudProvider === 'antigravity' && (
                                <Card className="p-4 gap-4">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex min-w-0 items-center gap-3">
                                            <ProviderMark provider="antigravity" name="Google Antigravity" />
                                            <div className="min-w-0">
                                                <h4 className="text-sm font-medium text-text-primary">Google Antigravity</h4>
                                                <p className="text-xs text-text-secondary" role="status">
                                                    {antigravityStatus.inProgress
                                                        ? t('Waiting for browser…')
                                                        : antigravityStatus.signedIn
                                                            ? t('Connected')
                                                            : t('Sign in with Google')}
                                                </p>
                                            </div>
                                        </div>
                                        <MeetingSwitch
                                            checked={!disabledProviders.includes('antigravity')}
                                            label={`${disabledProviders.includes('antigravity') ? t('Enable') : t('Disable')} Google Antigravity`}
                                            onChange={() => handleToggleProvider('antigravity', disabledProviders.includes('antigravity'))}
                                        />
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                        {antigravityStatus.inProgress || !antigravityStatus.signedIn ? (
                                            <>
                                                <MeetingButton
                                                    variant="primary"
                                                    size="sm"
                                                    isDisabled={antigravityStatus.inProgress || antigravityBusy}
                                                    onPress={() => void runAntigravityAction('login')}
                                                >
                                                    {antigravityStatus.inProgress
                                                        ? <><Loader2 size={13} className="animate-spin" aria-hidden="true" />{t('Waiting for browser…')}</>
                                                        : <><ExternalLink size={13} aria-hidden="true" />{t('Sign in with Google')}</>}
                                                </MeetingButton>
                                                {antigravityStatus.inProgress && (
                                                    <MeetingButton
                                                        variant="secondary"
                                                        size="sm"
                                                        onPress={() => window.electronAPI.antigravityCancelLogin().catch(() => setAntigravityError(t('Could not cancel sign-in. Try again.')))}
                                                    >
                                                        {t('Cancel')}
                                                    </MeetingButton>
                                                )}
                                            </>
                                        ) : (
                                            <>
                                                <MeetingButton variant="secondary" size="sm" onPress={() => void runAntigravityAction('logout')}>
                                                    {t('Disconnect')}
                                                </MeetingButton>
                                                {antigravityModels.length > 0 && !disabledProviders.includes('antigravity') && (
                                                    <div className="min-w-[220px] flex-1">
                                                        <ModelList
                                                            visionControl
                                                            models={antigravityModels.map(({ id, label }) => ({ id: `antigravity:${id}`, label }))}
                                                            enabled={cloudEnabledModels['antigravity'] || []}
                                                            onToggle={(modelId) => handleToggleModel('antigravity', modelId)}
                                                            onReset={() => handleResetModels('antigravity')}
                                                            defaultId={defaultModel.startsWith('antigravity:') ? defaultModel : undefined}
                                                            onSetDefault={(modelId) => void handleSetAntigravityDefault(modelId)}
                                                            error={modelSaveError['antigravity'] ? 'save-failed' : null}
                                                            refreshing={antigravityBusy}
                                                            onRefresh={() => void runAntigravityAction('models')}
                                                            catalogIsComplete
                                                        />
                                                    </div>
                                                )}
                                            </>
                                        )}
                                    </div>

                                    {antigravityStatus.signedIn && antigravityModels.length === 0 && (
                                        <div className="flex flex-wrap items-center gap-2">
                                            <p className="text-xs text-text-secondary">{t('No Antigravity models available.')}</p>
                                            <MeetingButton variant="secondary" size="sm" isDisabled={antigravityBusy} onPress={() => void runAntigravityAction('models')}>
                                                {antigravityBusy
                                                    ? <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                                                    : <RefreshCw size={12} aria-hidden="true" />}
                                                {t('Reload models')}
                                            </MeetingButton>
                                        </div>
                                    )}

                                    {antigravityStatus.signedIn && antigravityStatus.verificationRequired && (
                                        <div className="flex flex-wrap items-center gap-2">
                                            <p className="text-xs text-amber-400">{t('Verify this Google account to use Antigravity models.')}</p>
                                            <MeetingButton
                                                variant="secondary"
                                                size="sm"
                                                onPress={() => window.electronAPI.antigravityOpenVerification?.()
                                                    .then((res) => { if (!res.success) setAntigravityError(res.error || t('Could not open the Google verification page.')); })
                                                    .catch(() => setAntigravityError(t('Could not open the Google verification page.')))}
                                            >
                                                <ExternalLink size={12} aria-hidden="true" />
                                                {t('Verify account')}
                                            </MeetingButton>
                                        </div>
                                    )}
                                    {antigravityError && <p role="alert" className="text-xs text-red-400">{antigravityError}</p>}
                                </Card>
                            )}

                            {selectedCloudProvider === 'codex-cli' && (
                                <Card className="p-4 gap-4">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex min-w-0 items-center gap-3">
                                            <ProviderMark provider="codex" name="OpenAI Codex" />
                                            <div className="min-w-0">
                                                <h4 className="text-sm font-medium text-text-primary">OpenAI Codex</h4>
                                                <p className="text-xs text-text-secondary" role="status">
                                                    {codexOauthInProgress
                                                        ? t('Waiting for browser…')
                                                        : codexOauthStatus.signedIn
                                                            ? (codexOauthStatus.source === 'codex-cli' ? t('Using your Codex CLI login') : t('Connected'))
                                                            : t('Sign in with ChatGPT')}
                                                    {codexOauthStatus.signedIn && codexOauthStatus.email ? ` ${codexOauthStatus.email}` : ''}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-1.5">
                                            {codexOauthStatus.signedIn && codexOauthStatus.source !== 'codex-cli' && (
                                                <>
                                                    <MeetingButton
                                                        variant="ghost"
                                                        size="sm"
                                                        isIconOnly
                                                        ariaLabel={t('Refresh session')}
                                                        title={t('Refresh')}
                                                        isDisabled={codexOauthInProgress}
                                                        onPress={handleCodexRefresh}
                                                    >
                                                        <RefreshCw size={14} className={codexOauthInProgress ? 'animate-spin' : undefined} aria-hidden="true" />
                                                    </MeetingButton>
                                                    <MeetingButton
                                                        variant="ghost"
                                                        size="sm"
                                                        isIconOnly
                                                        ariaLabel={t('Sign out')}
                                                        title={t('Sign out')}
                                                        isDisabled={codexOauthInProgress}
                                                        onPress={handleCodexSignOut}
                                                    >
                                                        <LogOut size={14} aria-hidden="true" />
                                                    </MeetingButton>
                                                </>
                                            )}
                                            <MeetingSwitch
                                                checked={codexCliConfig.enabled && !disabledProviders.includes('codex-cli')}
                                                disabled={!codexOauthStatus.signedIn}
                                                label={`${codexCliConfig.enabled && !disabledProviders.includes('codex-cli') ? t('Disable') : t('Enable')} OpenAI Codex`}
                                                onChange={() => {
                                                    const nextOn = !(codexCliConfig.enabled && !disabledProviders.includes('codex-cli'));
                                                    void saveCodexCliConfig({ ...codexCliConfig, enabled: nextOn });
                                                    void handleToggleProvider('codex-cli', nextOn);
                                                }}
                                            />
                                        </div>
                                    </div>

                                    {(!codexOauthStatus.signedIn || codexOauthStatus.source === 'codex-cli') && (
                                        <div className="flex flex-wrap items-center gap-2">
                                            <MeetingButton
                                                variant="primary"
                                                size="sm"
                                                isDisabled={codexOauthInProgress || codexAuthAction !== 'idle'}
                                                onPress={() => handleCodexAuthAction('login')}
                                            >
                                                {codexOauthInProgress || codexAuthAction === 'login'
                                                    ? <><Loader2 size={13} className="animate-spin" aria-hidden="true" />{t('Waiting for browser…')}</>
                                                    : <><ExternalLink size={13} aria-hidden="true" />{t('Sign in with ChatGPT')}</>}
                                            </MeetingButton>
                                        </div>
                                    )}

                                    {codexAuthMessage && (
                                        <p role={codexAuthStatus === 'error' ? 'alert' : 'status'} className={`text-xs ${codexAuthStatus === 'error' ? 'text-red-400' : 'text-text-secondary'}`}>
                                            {codexAuthMessage}
                                        </p>
                                    )}

                                    {codexOauthStatus.signedIn && codexCliConfig.enabled && (
                                        <div className="space-y-3">
                                            {!disabledProviders.includes('codex-cli') && (
                                                <ModelList
                                                    visionControl
                                                    models={effectiveModels('codex-cli')}
                                                    enabled={cloudEnabledModels['codex-cli'] || []}
                                                    onToggle={(modelId) => handleToggleModel('codex-cli', modelId)}
                                                    onReset={() => handleResetModels('codex-cli')}
                                                    defaultId={codexCliSelectorId(codexCliConfig.model)}
                                                    onSetDefault={(modelId) => void handleSetCodexDefault(modelId)}
                                                    error={modelSaveError['codex-cli'] ? 'save-failed' : null}
                                                    refreshing={codexModelsRefreshing}
                                                    onRefresh={codexModelsFromCli ? () => void handleRefreshCodexModels() : undefined}
                                                    catalogIsComplete={codexModelsFromCli}
                                                />
                                            )}

                                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                                <div className="space-y-1">
                                                    <label className="text-xs font-medium text-text-secondary">{t('Reasoning Effort')}</label>
                                                    {(() => {
                                                        const valid = getValidCodexReasoningEfforts(codexCliConfig.model);
                                                        const value = codexCliConfig.modelReasoningEffort && valid.includes(codexCliConfig.modelReasoningEffort)
                                                            ? codexCliConfig.modelReasoningEffort : '';
                                                        return (
                                                            <MeetingSelect
                                                                ariaLabel={t('Reasoning Effort')}
                                                                value={value}
                                                                options={[
                                                                    { id: '', label: t('None (default)') },
                                                                    ...CODEX_MODEL_REASONING_EFFORTS
                                                                        .filter((effort) => effort !== 'none' && valid.includes(effort))
                                                                        .map((effort) => ({ id: effort, label: effort.charAt(0).toUpperCase() + effort.slice(1) })),
                                                                ]}
                                                                onChange={(effort) => saveCodexCliConfig({ ...codexCliConfig, modelReasoningEffort: effort || undefined })}
                                                            />
                                                        );
                                                    })()}
                                                </div>
                                                <div className="space-y-1">
                                                    <label className="text-xs font-medium text-text-secondary">{t('Service Tier')}</label>
                                                    <MeetingSelect
                                                        ariaLabel={t('Service Tier')}
                                                        value={codexCliConfig.serviceTier ?? 'default'}
                                                        options={CODEX_SERVICE_TIERS.map((tier) => ({
                                                            id: tier,
                                                            label: tier.charAt(0).toUpperCase() + tier.slice(1),
                                                        }))}
                                                        onChange={(serviceTier) => saveCodexCliConfig({ ...codexCliConfig, serviceTier: serviceTier as typeof CODEX_SERVICE_TIERS[number] })}
                                                    />
                                                </div>
                                                <div className="space-y-1">
                                                    <label className="text-xs font-medium text-text-secondary">{t('Timeout (ms)')}</label>
                                                    <MeetingInput
                                                        type="number"
                                                        value={codexCliConfig.timeoutMs}
                                                        min={1000}
                                                        aria-label={t('Timeout (ms)')}
                                                        onChange={(e) => setCodexCliConfig((prev) => ({ ...prev, timeoutMs: Number(e.target.value) }))}
                                                        onBlur={() => saveCodexCliConfig()}
                                                    />
                                                </div>
                                                <div className="flex items-end">
                                                    <MeetingButton
                                                        variant="secondary"
                                                        size="sm"
                                                        className="w-full"
                                                        isDisabled={codexCliStatus === 'testing'}
                                                        onPress={handleTestCodexCli}
                                                    >
                                                        {codexCliStatus === 'testing'
                                                            ? <><Loader2 size={12} className="animate-spin" aria-hidden="true" />{t('Testing…')}</>
                                                            : codexCliStatus === 'success'
                                                                ? <><Check size={12} aria-hidden="true" />{t('Passed')}</>
                                                                : codexCliStatus === 'error'
                                                                    ? <><AlertCircle size={12} aria-hidden="true" />{t('Failed')}</>
                                                                    : t('Test connection')}
                                                    </MeetingButton>
                                                </div>
                                            </div>
                                            {codexCliStatus === 'error' && codexCliError && (
                                                <p role="alert" className="text-xs text-red-400">{codexCliError}</p>
                                            )}
                                        </div>
                                    )}
                                </Card>
                            )}
                        </div>
                    )}

                    {activeTab === 'gateways' && (
                        <div className="space-y-4">
                            <Card className="p-4 gap-4">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex min-w-0 items-center gap-3">
                                        <ProviderMark provider="ninerouter" name="9Router" />
                                        <div className="min-w-0">
                                            <h4 className="text-sm font-medium text-text-primary">9Router</h4>
                                            <p className="text-xs text-text-secondary">{t('Self-hosted fallback gateway')}</p>
                                        </div>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1.5">
                                        <MeetingButton
                                            variant="ghost"
                                            size="sm"
                                            isIconOnly
                                            ariaLabel={t('Docs')}
                                            title={t('Docs')}
                                            onPress={() => window.electronAPI?.openExternal('https://github.com/decolua/9router')}
                                        >
                                            <ExternalLink size={14} aria-hidden="true" />
                                        </MeetingButton>
                                        {hasStoredKey.ninerouter && (
                                            <MeetingSwitch
                                                checked={!disabledProviders.includes('ninerouter')}
                                                label={`${disabledProviders.includes('ninerouter') ? t('Enable') : t('Disable')} 9Router`}
                                                onChange={() => handleToggleProvider('ninerouter', disabledProviders.includes('ninerouter'))}
                                            />
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <div className="space-y-1 sm:col-span-2">
                                        <label className="text-xs font-medium text-text-secondary">{t('Base URL')}</label>
                                        <MeetingInput
                                            value={ninerouterBaseURL}
                                            onChange={(e) => { setNinerouterBaseURL(e.target.value); setNinerouterTest({ testing: false }); }}
                                            aria-label={t('Base URL')}
                                            placeholder="http://localhost:20128/v1"
                                            className="font-mono"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-xs font-medium text-text-secondary">{t('API Key')}</label>
                                        <MeetingInput
                                            type="password"
                                            value={ninerouterApiKey}
                                            onChange={(e) => { setNinerouterApiKey(e.target.value); setNinerouterTest({ testing: false }); }}
                                            aria-label={t('API Key')}
                                            placeholder={hasStoredKey.ninerouter ? '••••••••' : 'sk-...'}
                                            className="font-mono"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-xs font-medium text-text-secondary">{t('Max Output Tokens')}</label>
                                        <MeetingSelect
                                            ariaLabel={t('Max Output Tokens')}
                                            value={ninerouterMaxTokens}
                                            options={LITELLM_MAX_TOKENS_OPTIONS.map((option) => ({ id: option.id, label: option.name }))}
                                            onChange={setNinerouterMaxTokens}
                                        />
                                    </div>
                                    {(() => {
                                        const selectedModel = (preferredModels['ninerouter'] || '').replace(/^ninerouter\//, '');
                                        const options = ninerouterThinkingOptions(selectedModel ? ninerouterModelMeta[selectedModel] : undefined);
                                        if (options.length === 0) return null;
                                        return (
                                            <div className="space-y-1 sm:col-span-2">
                                                <label className="text-xs font-medium text-text-secondary">{t('Thinking')}</label>
                                                <MeetingSelect
                                                    ariaLabel={t('Thinking')}
                                                    value={ninerouterThinking || options[0].id}
                                                    options={options.map((option) => ({ id: option.id, label: option.name }))}
                                                    onChange={setNinerouterThinking}
                                                />
                                            </div>
                                        );
                                    })()}
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    <MeetingButton
                                        variant="secondary"
                                        size="sm"
                                        isDisabled={!ninerouterBaseURL.trim() || !!savingStatus.ninerouter}
                                        onPress={handleSaveNinerouter}
                                    >
                                        {savingStatus.ninerouter ? t('Saving…') : savedStatus.ninerouter ? t('Saved') : t('Save')}
                                    </MeetingButton>
                                    <MeetingButton
                                        variant="secondary"
                                        size="sm"
                                        isDisabled={!ninerouterBaseURL.trim() || ninerouterTest.testing}
                                        onPress={handleTestNinerouter}
                                    >
                                        {ninerouterTest.testing
                                            ? <><Loader2 size={12} className="animate-spin" aria-hidden="true" />{t('Testing…')}</>
                                            : t('Test connection')}
                                    </MeetingButton>
                                    {hasStoredKey.ninerouter && (
                                        <MeetingButton variant="ghost" size="sm" onPress={handleRemoveNinerouter}>
                                            {t('Remove')}
                                        </MeetingButton>
                                    )}
                                    {hasStoredKey.ninerouter && (
                                        <div className="min-w-[220px] flex-1">
                                            <ModelList
                                                visionControl
                                                models={effectiveModels('ninerouter')}
                                                enabled={cloudEnabledModels['ninerouter'] || []}
                                                onToggle={(modelId) => handleToggleModel('ninerouter', modelId)}
                                                onReset={() => handleResetModels('ninerouter')}
                                                defaultId={preferredModels['ninerouter']}
                                                onSetDefault={(modelId) => handleSetDefaultModel('ninerouter', modelId)}
                                                optIn
                                                onBulkToggle={(ids, enable) => handleBulkToggleModels('ninerouter', ids, enable)}
                                                error={modelSaveError['ninerouter'] ? 'save-failed' : null}
                                                refreshing={isRefreshingNinerouter}
                                                onRefresh={handleRefreshNinerouterModels}
                                                onFirstOpen={() => { if (ninerouterModels.length === 0) handleRefreshNinerouterModels(); }}
                                            />
                                        </div>
                                    )}
                                </div>
                                {ninerouterTest.message && (
                                    <p role="status" className={`text-xs ${ninerouterTest.ok ? 'text-text-secondary' : 'text-red-400'}`}>
                                        {ninerouterTest.message}
                                    </p>
                                )}
                            </Card>

                            <Card className="p-4 gap-4">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex min-w-0 items-center gap-3">
                                        <ProviderMark provider="ollama" name="Ollama" />
                                        <div className="min-w-0">
                                            <h4 className="text-sm font-medium text-text-primary">Ollama</h4>
                                            <p className="text-xs text-text-secondary" role="status">
                                                {ollamaStatus === 'checking'
                                                    ? t('Checking…')
                                                    : ollamaStatus === 'fixing'
                                                        ? t('Starting Ollama…')
                                                        : ollamaStatus === 'not-found'
                                                            ? t('Not running')
                                                            : t('Connected')}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1.5">
                                        <MeetingButton
                                            variant="ghost"
                                            size="sm"
                                            isIconOnly
                                            ariaLabel={t('Refresh')}
                                            title={t('Refresh')}
                                            isDisabled={isRefreshingOllama}
                                            onPress={async () => {
                                                setIsRefreshingOllama(true);
                                                await checkOllama(false);
                                                setTimeout(() => setIsRefreshingOllama(false), 500);
                                            }}
                                        >
                                            <RefreshCw size={14} className={isRefreshingOllama ? 'animate-spin' : undefined} aria-hidden="true" />
                                        </MeetingButton>
                                        <MeetingSwitch
                                            checked={!disabledProviders.includes('ollama')}
                                            label={`${disabledProviders.includes('ollama') ? t('Enable') : t('Disable')} Ollama`}
                                            onChange={() => handleToggleProvider('ollama', disabledProviders.includes('ollama'))}
                                        />
                                    </div>
                                </div>

                                {ollamaStatus === 'not-found' && (
                                    <div className="flex flex-wrap items-center gap-2">
                                        <p className="text-xs text-text-secondary">{t('Ollama is not running.')}</p>
                                        <MeetingButton variant="secondary" size="sm" onPress={handleFixOllama}>
                                            {t('Auto-fix')}
                                        </MeetingButton>
                                    </div>
                                )}

                                {ollamaStatus === 'detected' && ollamaModels.length === 0 && (
                                    <p className="text-xs text-text-secondary">
                                        {t('Ollama is running but has no chat models.')}
                                    </p>
                                )}

                                {ollamaStatus === 'detected' && ollamaModels.length > 0 && (
                                    <div className="space-y-1">
                                        {ollamaModels.map((model) => {
                                            const pickerId = `ollama-${model}`;
                                            const state = ollamaVision.states[pickerId];
                                            return (
                                                <React.Fragment key={model}>
                                                    <div className="flex items-center gap-2 py-1">
                                                        <span className="min-w-0 flex-1 truncate font-mono text-xs text-text-primary">{model}</span>
                                                        {state && (
                                                            <VisionButton
                                                                state={state}
                                                                open={ollamaVisionOpen === model}
                                                                onToggle={() => setOllamaVisionOpen((cur) => (cur === model ? null : model))}
                                                            />
                                                        )}
                                                    </div>
                                                    {state && ollamaVisionOpen === model && (
                                                        <VisionDetail
                                                            state={state}
                                                            onSet={(setting) => { void ollamaVision.set(pickerId, setting); }}
                                                            onRetest={() => { void ollamaVision.retest(pickerId); }}
                                                        />
                                                    )}
                                                </React.Fragment>
                                            );
                                        })}
                                    </div>
                                )}
                            </Card>

                            <Card className="p-4 gap-4">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex min-w-0 items-center gap-3">
                                        <ProviderMark provider="custom" name="Custom Providers" />
                                        <div className="min-w-0">
                                            <h4 className="text-sm font-medium text-text-primary">{t('Custom Providers')}</h4>
                                            <p className="text-xs text-text-secondary">{t('Add your own cURL endpoint.')}</p>
                                        </div>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-2">
                                        {!isEditingCustom && (
                                            <MeetingButton variant="secondary" size="sm" onPress={handleNewProvider}>
                                                <Plus size={14} aria-hidden="true" />
                                                {t('Add Provider')}
                                            </MeetingButton>
                                        )}
                                        {customProviders.length > 0 && (
                                            <MeetingSwitch
                                                checked={!disabledProviders.includes('custom')}
                                                label={`${disabledProviders.includes('custom') ? t('Enable') : t('Disable')} custom providers`}
                                                onChange={() => handleToggleProvider('custom', disabledProviders.includes('custom'))}
                                            />
                                        )}
                                    </div>
                                </div>

                                {isEditingCustom ? (
                                    <div className="space-y-3">
                                        <div className="space-y-1">
                                            <label className="text-xs font-medium text-text-secondary">{t('Provider Name')}</label>
                                            <MeetingInput
                                                value={customName}
                                                onChange={(e) => setCustomName(e.target.value)}
                                                aria-label={t('Provider Name')}
                                                placeholder={t('My Custom LLM')}
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <label className="text-xs font-medium text-text-secondary">{t('cURL Command')}</label>
                                            <MeetingTextArea
                                                value={customCurl}
                                                onChange={(e) => setCustomCurl(e.target.value)}
                                                aria-label={t('cURL Command')}
                                                title={t('Use {{TEXT}} for the prompt and {{IMAGE_BASE64}} for a screenshot.')}
                                                placeholder={`curl https://api.openai.com/v1/chat/completions ... "content": "{{TEXT}}"`}
                                                rows={6}
                                                className="font-mono"
                                            />
                                        </div>
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            <div className="space-y-1">
                                                <label className="text-xs font-medium text-text-secondary">{t('Response JSON Path')}</label>
                                                <MeetingInput
                                                    value={customResponsePath}
                                                    onChange={(e) => setCustomResponsePath(e.target.value)}
                                                    aria-label={t('Response JSON Path')}
                                                    placeholder="choices[0].message.content"
                                                    className="font-mono"
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-xs font-medium text-text-secondary">{t('Screenshot / Vision Support')}</label>
                                                <MeetingSelect
                                                    ariaLabel={t('Screenshot / Vision Support')}
                                                    value={customVision}
                                                    options={[
                                                        { id: 'auto', label: t('Auto-detect') },
                                                        { id: 'on', label: t('Always send screenshots') },
                                                        { id: 'off', label: t('Never send screenshots') },
                                                    ]}
                                                    onChange={(value) => setCustomVision(value as 'auto' | 'on' | 'off')}
                                                />
                                            </div>
                                        </div>
                                        {curlError && <p role="alert" className="text-xs text-red-400">{curlError}</p>}
                                        <div className="flex justify-end gap-2">
                                            <MeetingButton variant="secondary" size="sm" onPress={() => setIsEditingCustom(false)}>
                                                {t('Cancel')}
                                            </MeetingButton>
                                            <MeetingButton variant="secondary" size="sm" onPress={handleSaveCustom}>
                                                <Save size={14} aria-hidden="true" />
                                                {t('Save Provider')}
                                            </MeetingButton>
                                        </div>
                                    </div>
                                ) : customProviders.length === 0 ? (
                                    <p className="text-xs text-text-secondary">{t('No custom providers added yet.')}</p>
                                ) : (
                                    <div className="space-y-1">
                                        {customProviders.map((provider) => (
                                            <div key={provider.id} className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-bg-component">
                                                <ProviderMark provider="custom" name={provider.name} />
                                                <div className="min-w-0 flex-1">
                                                    <p className="truncate text-sm text-text-primary">{provider.name}</p>
                                                    {provider.responsePath && (
                                                        <p className="truncate font-mono text-xs text-text-tertiary">{provider.responsePath}</p>
                                                    )}
                                                </div>
                                                <MeetingButton
                                                    variant="ghost"
                                                    size="sm"
                                                    isIconOnly
                                                    ariaLabel={t('Edit')}
                                                    title={t('Edit')}
                                                    onPress={() => handleEditProvider(provider)}
                                                >
                                                    <Edit2 size={14} aria-hidden="true" />
                                                </MeetingButton>
                                                <MeetingButton
                                                    variant="ghost"
                                                    size="sm"
                                                    isIconOnly
                                                    ariaLabel={t('Delete')}
                                                    title={t('Delete')}
                                                    onPress={() => handleDeleteCustom(provider.id)}
                                                >
                                                    <Trash2 size={14} aria-hidden="true" />
                                                </MeetingButton>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </Card>
                        </div>
                    )}

                    {activeTab === 'vision' && (
                        <div className="space-y-4">
                            <Card className="meetingus-settings-card">
                                <div className="meetingus-settings-row-main">
                                    <div className="min-w-0">
                                        <h4 className="settings-title text-text-primary" title={t('Use a local vision model only. Cloud vision is never called.')}>
                                            {t('Keep screenshots on this device')}
                                        </h4>
                                        {visionLocalOnly && !localFallbackAvailable && (
                                            <p className="mt-0.5 text-xs text-amber-400">
                                                {t('No local vision model is installed. Screenshot questions will be refused.')}
                                            </p>
                                        )}
                                    </div>
                                    <MeetingSwitch
                                        checked={visionLocalOnly}
                                        label={t('Keep screenshots on this device')}
                                        onChange={(next) => applyVisionMode(next, visionRequired)}
                                    />
                                </div>

                                <div className="meetingus-settings-row-main">
                                    <h4 className="settings-title text-text-primary" title={t('Fail instead of answering without the screenshot.')}>
                                        {t('Require a vision-capable provider')}
                                    </h4>
                                    <MeetingSwitch
                                        checked={visionRequired}
                                        disabled={visionLocalOnly}
                                        label={t('Require a vision-capable provider')}
                                        onChange={(next) => applyVisionMode(visionLocalOnly, next)}
                                    />
                                </div>

                                <div className="meetingus-settings-row-main">
                                    <h4 className="settings-title text-text-primary" title={t('Highest-resolution capture in coding and technical interview modes.')}>
                                        {t('High-resolution capture for code')}
                                    </h4>
                                    <MeetingSwitch
                                        checked={technicalInterviewVisionFirst}
                                        label={t('High-resolution capture for code')}
                                        onChange={(next) => {
                                            setTechnicalInterviewVisionFirst(next);
                                            const api: any = window.electronAPI;
                                            if (api?.setTechnicalInterviewVisionFirst) {
                                                api.setTechnicalInterviewVisionFirst(next);
                                            } else {
                                                window.electronAPI?.setTechnicalInterviewDirectVision?.(next);
                                            }
                                        }}
                                    />
                                </div>
                            </Card>

                            <Card className="meetingus-settings-card">
                                <div className="px-4 pt-3 pb-1">
                                    <h4 className="settings-title text-text-primary" title={t('What cloud AI providers are allowed to receive.')}>
                                        {t('Cloud provider data scopes')}
                                    </h4>
                                </div>
                                {SCOPE_ROWS.map(({ key, labelKey, Icon }) => {
                                    const allowed = providerDataScopes[key] !== false;
                                    const label = t(labelKey);
                                    const rowLocal = localFallbackFor(key);
                                    const isKillSwitch = key === 'transcript' && !rowLocal;
                                    const status = allowed
                                        ? ''
                                        : rowLocal
                                            ? t('Handled on-device')
                                            : isKillSwitch
                                                ? t('Blocks cloud requests')
                                                : t('Omitted from context');
                                    return (
                                        <div key={key} className="meetingus-settings-row-main">
                                            <div className="meetingus-settings-row-label">
                                                <div className="meetingus-settings-row-icon">
                                                    <Icon size={16} aria-hidden="true" />
                                                </div>
                                                <div className="min-w-0">
                                                    <h5 className="settings-title text-text-primary">{label}</h5>
                                                    {status && <p className="text-xs text-text-secondary">{status}</p>}
                                                </div>
                                            </div>
                                            <MeetingSwitch
                                                checked={allowed}
                                                label={`${t('Allow')} ${label} ${t('to cloud providers')}`}
                                                onChange={() => {
                                                    const next = { ...providerDataScopes, [key]: !allowed };
                                                    setProviderDataScopes(next);
                                                    window.electronAPI?.setProviderDataScopes?.(next);
                                                }}
                                            />
                                        </div>
                                    );
                                })}
                            </Card>

                            {visionLocalOnly && !localFallbackAvailable && (
                                <p className="text-xs text-amber-400">
                                    {t('Install a vision-capable model under Local & Gateways.')}
                                </p>
                            )}
                            {providerDataScopes.transcript === false && !localFallbackFor('transcript') && (
                                <p role="status" className="text-xs text-amber-400">
                                    {t('With Transcripts off and no local model, cloud requests are refused entirely.')}
                                </p>
                            )}
                            {disabledScopeCount > 0 && !localFallbackFor('reference_files') && providerDataScopes.transcript !== false && (
                                <p role="status" className="text-xs text-amber-400">
                                    {t('Disabled types are dropped from context. Select a local model to keep them.')}
                                </p>
                            )}
                        </div>
                    )}
                </Tabs.Panel>
            </Tabs>
        </div>
    );
};
