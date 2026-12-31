import type { FC } from 'react';
import { ChevronDown, FileText, LayoutGrid, RotateCw } from 'lucide-react';
import { Dropdown, MeetingButton } from '@meetingus/ui';
import { Header } from 'react-aria-components/Header';
import { quickNoteTemplates } from '../../../electron/services/meeting/noteTemplates';
import type { TemplateOption } from '../meeting/notesFeedback';

/**
 * The notes' template menu after Stop (2026-10-20), as Granola's Enhanced ⌄:
 * write the notes again as they are, in one of the quick templates, or in any
 * template from the gallery (All templates…). The user's modes follow, as the
 * meeting page's "Regenerate as" lists them, so a mode's own sections stay one
 * pick away. A pick main refused for want of Pro is marked.
 */

export type TemplatePick =
    | { kind: 'rewrite' }
    | { kind: 'template'; id: string; name: string }
    | { kind: 'gallery' }
    | { kind: 'mode'; option: TemplateOption };

export const NotesTemplateMenu: FC<{
    /** What wrote the notes shown, by name. */
    currentName: string;
    /** The note template that wrote them, if one did. */
    currentTemplateId: string | null;
    modes: TemplateOption[];
    disabled: boolean;
    /** Template and mode ids main refused for want of Pro. */
    needsPro: ReadonlySet<string>;
    onPick: (pick: TemplatePick) => void;
}> = ({ currentName, currentTemplateId, modes, disabled, needsPro, onPick }) => {
    const currentMode = modes.find((mode) => mode.current);
    const pro = <span className="ml-auto shrink-0 text-xs text-muted">Needs Pro</span>;

    return (
        <Dropdown>
            <MeetingButton size="sm" ariaLabel={`Notes template: ${currentName}`} isDisabled={disabled}>
                <span className="truncate max-w-[180px]">{currentName}</span>
                <ChevronDown size={14} />
            </MeetingButton>
            <Dropdown.Popover placement="bottom start" className="w-64">
                <Dropdown.Menu aria-label="Notes template" shouldCloseOnSelect>
                    <Dropdown.Item id="rewrite" onAction={() => onPick({ kind: 'rewrite' })}>
                        <RotateCw size={16} /> Rewrite notes
                    </Dropdown.Item>
                    <Dropdown.Section selectionMode="single" selectedKeys={currentTemplateId ? [`template:${currentTemplateId}`] : []}>
                        <Header className="px-2 py-1 text-xs text-muted">Templates</Header>
                        {quickNoteTemplates().map((t) => (
                            <Dropdown.Item key={t.id} id={`template:${t.id}`} textValue={t.name} onAction={() => onPick({ kind: 'template', id: t.id, name: t.name })}>
                                <FileText size={16} className="shrink-0" />
                                <span className="truncate">{t.name}</span>
                                {needsPro.has(t.id) ? pro : <Dropdown.ItemIndicator />}
                            </Dropdown.Item>
                        ))}
                    </Dropdown.Section>
                    <Dropdown.Item id="gallery" onAction={() => onPick({ kind: 'gallery' })}>
                        <LayoutGrid size={16} /> All templates…
                    </Dropdown.Item>
                    {modes.length > 0 && (
                        <Dropdown.Section selectionMode="single" selectedKeys={!currentTemplateId && currentMode ? [`mode:${currentMode.id}`] : []}>
                            <Header className="px-2 py-1 text-xs text-muted">Modes</Header>
                            {modes.map((m) => (
                                <Dropdown.Item key={m.id} id={`mode:${m.id}`} textValue={m.name} onAction={() => onPick({ kind: 'mode', option: m })}>
                                    <span className="truncate">{m.name}</span>
                                    {needsPro.has(m.id) ? pro : <Dropdown.ItemIndicator />}
                                </Dropdown.Item>
                            ))}
                        </Dropdown.Section>
                    )}
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
};
