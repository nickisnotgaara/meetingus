import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Lock, Search, X } from 'lucide-react';
import { Card, MeetingButton, MeetingInput } from '@meetingus/ui';
import { Header, ListBox, ListBoxItem, ListBoxSection } from 'react-aria-components';
import { NOTE_TEMPLATES, NOTE_TEMPLATE_GROUPS, searchNoteTemplates, type NoteTemplate } from '../../../electron/services/meeting/noteTemplates';
import { noteTemplateGlyph } from './noteTemplateIcons';

const WIDE_MIN = 640;
function useWide(): boolean {
    const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.innerWidth >= WIDE_MIN);
    useEffect(() => {
        const on = () => setWide(window.innerWidth >= WIDE_MIN);
        window.addEventListener('resize', on);
        return () => window.removeEventListener('resize', on);
    }, []);
    return wide;
}

const Tile: React.FC<{ t: NoteTemplate }> = ({ t }) => {
    const Glyph = noteTemplateGlyph(t.id);
    return (
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-default text-muted">
            <Glyph size={18} strokeWidth={1.75} />
        </span>
    );
};

export const NoteTemplateGallery: React.FC<{
    appliedId: string | null;
    initialId?: string | null;
    query: string;
    onQuery: (q: string) => void;
    onEngageSearch?: (e: React.MouseEvent<HTMLElement>) => void;
    searchHookTyping?: boolean;
    onApply: (id: string) => void;
    onClose: () => void;
}> = ({ appliedId, initialId, query, onQuery, onEngageSearch, searchHookTyping, onApply, onClose }) => {
    const wide = useWide();
    const [pickedId, setPickedId] = useState<string>(() => initialId ?? appliedId ?? NOTE_TEMPLATES[0].id);
    const [showDetail, setShowDetail] = useState(!!initialId);
    const found = useMemo(() => searchNoteTemplates(query), [query]);
    const picked: NoteTemplate = NOTE_TEMPLATES.find((t) => t.id === pickedId) ?? NOTE_TEMPLATES[0];

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const shownGroups = NOTE_TEMPLATE_GROUPS.filter((g) => found.some((t) => t.group === g));
    const list = (
        <div className={`flex min-h-0 flex-col ${wide ? 'w-[200px] shrink-0 border-r border-border' : 'flex-1'}`}>
            <div className="flex items-center gap-1 px-3 pt-2">
                <label className="flex min-w-0 flex-1 items-center gap-2" onMouseDown={onEngageSearch}>
                    <Search size={16} className="shrink-0 text-muted" aria-hidden="true" />
                    <MeetingInput
                        value={query}
                        onChange={(e) => onQuery(e.target.value)}
                        placeholder="Search templates…"
                        aria-label="Search templates"
                        data-hook-typing={searchHookTyping ? 'true' : undefined}
                        className="min-w-0 flex-1"
                    />
                </label>
                {query && (
                    <MeetingButton size="sm" variant="icon" ariaLabel="Clear search" onMouseDown={(e) => e.preventDefault()} onPress={() => onQuery('')}>
                        <X size={16} />
                    </MeetingButton>
                )}
            </div>
            <ListBox
                aria-label="Templates"
                className="list-box min-h-0 flex-1 overflow-y-auto px-3 pb-3"
                selectionMode="single"
                disallowEmptySelection
                selectedKeys={wide ? [picked.id] : []}
                onSelectionChange={(selection) => {
                    if (selection === 'all') return;
                    const [id] = selection;
                    if (typeof id !== 'string') return;
                    setPickedId(id);
                    setShowDetail(true);
                }}
                renderEmptyState={() => <p className="px-2 py-3 text-sm text-muted">No templates match.</p>}
            >
                {shownGroups.map((group) => (
                    <ListBoxSection key={group} className="list-box-section">
                        <Header className="px-2 py-2 text-xs font-medium text-muted">{group}</Header>
                        {found.filter((t) => t.group === group).map((t) => (
                            <ListBoxItem key={t.id} id={t.id} textValue={t.name} className="list-box-item">
                                <Tile t={t} />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm">{t.name}</span>
                                    <span className="block truncate text-xs text-muted">Meetingus</span>
                                </span>
                                {t.id === appliedId && <Check size={16} className="shrink-0 text-accent" aria-label="In use" />}
                            </ListBoxItem>
                        ))}
                    </ListBoxSection>
                ))}
            </ListBox>
        </div>
    );

    const sectionLabel = 'mb-3 text-sm font-medium text-muted';
    const detail = (
        <div className={`min-h-0 min-w-0 flex-1 overflow-y-auto pb-8 pt-4 ${wide ? 'px-8' : 'px-6'}`}>
            {!wide && (
                <MeetingButton size="sm" variant="ghost" onPress={() => setShowDetail(false)} className="mb-4">
                    <ArrowLeft size={16} /> All templates
                </MeetingButton>
            )}
            <div className="flex items-center gap-4">
                <Tile t={picked} />
                <h3 className="min-w-0 break-words text-2xl font-semibold leading-8">{picked.name}</h3>
            </div>
            <div className="mt-4 flex items-center gap-2 text-sm">
                <span aria-hidden className="meetingus-note-gallery-mark shrink-0" />
                <span className="meetingus-inline-brand">meetingus</span>
                <Lock size={12} className="ml-2 shrink-0 text-muted" aria-hidden />
                <span className="text-muted">View only</span>
            </div>
            <div className="mt-6 border-t border-border pt-6">
                <div className={sectionLabel}>Meeting Context</div>
                <Card className="p-4"><p className="text-base leading-6">{picked.context}</p></Card>
                <div className={`${sectionLabel} mt-6`}>Sections</div>
                <div className="flex flex-col gap-2">
                    {picked.sections.map((s) => (
                        <Card key={s.title} className="gap-1 px-4 py-3">
                            <div className="text-base font-semibold">{s.title}</div>
                            <div className="text-sm text-muted">{s.description}</div>
                        </Card>
                    ))}
                </div>
            </div>
        </div>
    );

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div role="dialog" aria-modal="true" aria-label="Note templates" className="flex h-full max-h-[768px] w-full max-w-[1014px] flex-col overflow-hidden rounded-2xl border border-border bg-surface text-surface-foreground shadow-lg">
                <div className="flex shrink-0 items-center justify-between px-4 py-2">
                    <h2 className="font-medium">Note templates</h2>
                    <MeetingButton size="sm" variant="icon" ariaLabel="Close" onPress={onClose}><X size={16} /></MeetingButton>
                </div>
                <div className="flex min-h-0 flex-1">
                    {wide ? <>{list}{detail}</> : (showDetail ? detail : list)}
                </div>
                {(wide || showDetail) && (
                    <div className="flex shrink-0 items-center justify-end border-t border-border px-4 py-2">
                        <MeetingButton size="sm" variant="primary" isDisabled={picked.id === appliedId} onPress={() => onApply(picked.id)}>
                            {picked.id === appliedId ? 'In use' : 'Apply template'}
                        </MeetingButton>
                    </div>
                )}
            </div>
        </div>
    );
};
