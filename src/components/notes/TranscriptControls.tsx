import { useEffect, useState, type FC } from 'react';
import { ChevronDown, Languages } from 'lucide-react';
import { Dropdown, MeetingButton, MeetingSelect } from '@meetingus/ui';
import { isInternalCaptureDevice } from '../../../electron/audio/audioDeviceSelection.mjs';
import { isRecognitionLanguageOffered } from '../../../electron/config/languages';
import { languageButtonLabel, micButtonLabel, notepadLanguageChoices, type LanguageEntry } from './notepadView';

const SAVED_INPUT_KEY = 'preferredInputDeviceId';

function readSaved(): string | null {
    try { return localStorage.getItem(SAVED_INPUT_KEY); } catch { return null; }
}
function writeSaved(id: string): void {
    try { localStorage.setItem(SAVED_INPUT_KEY, id); } catch { /* the meeting still switches */ }
}

export const TranscriptControls: FC = () => {
    const [devices, setDevices] = useState<Array<{ id: string; name: string }>>([]);
    const [saved, setSaved] = useState<string | null>(() => readSaved());
    const [actual, setActual] = useState<string | null>(null);
    const [provider, setProvider] = useState('');
    const [languages, setLanguages] = useState<Record<string, LanguageEntry>>({});
    const [language, setLanguage] = useState('');

    useEffect(() => {
        const api = window.electronAPI;
        if (!api) return;
        api.getInputDevices?.()
            .then((list) => { if (Array.isArray(list)) setDevices(list.filter((d) => d && !isInternalCaptureDevice(d.id) && !isInternalCaptureDevice(d.name))); })
            .catch(() => {});
        api.getSttProvider?.().then((p) => setProvider(typeof p === 'string' ? p : '')).catch(() => {});
        api.getRecognitionLanguages?.().then((l) => { if (l && typeof l === 'object') setLanguages(l as Record<string, LanguageEntry>); }).catch(() => {});
        api.getSttLanguage?.().then((k) => setLanguage(typeof k === 'string' ? k : '')).catch(() => {});
        const off = api.onDeviceSelectionApplied?.((p) => {
            if (p?.kind === 'input') setActual(p.fellBack ? p.actual : null);
        });
        return () => { off?.(); };
    }, []);

    const pickMic = (id: string) => {
        setSaved(id);
        setActual(null);
        writeSaved(id);
        void window.electronAPI?.setMeetingInputDevice?.(id).catch(() => {});
    };
    const pickLanguage = (key: string) => {
        setLanguage(key);
        void window.electronAPI?.setRecognitionLanguage?.(key).catch(() => {});
    };

    const choices = provider ? notepadLanguageChoices(provider, languages, (k) => isRecognitionLanguageOffered(k, null, null, provider)) : null;
    const micLabel = actual ?? micButtonLabel(devices, saved);
    const languageLabel = languageButtonLabel(language, languages);

    return (
        <div className="ml-auto flex min-w-0 items-center gap-2">
            <Dropdown>
                <MeetingButton size="sm" className="min-w-0" ariaLabel={`Microphone: ${micLabel}`} title="Microphone">
                    <span className="max-w-[150px] truncate">{micLabel}</span>
                    <ChevronDown size={14} className="shrink-0" />
                </MeetingButton>
                <Dropdown.Popover placement="top end" className="w-64">
                    <Dropdown.Menu
                        aria-label="Microphone"
                        selectionMode="single"
                        selectedKeys={[saved || 'default']}
                        shouldCloseOnSelect
                        renderEmptyState={() => <p className="p-2 text-sm text-muted">No microphones found.</p>}
                    >
                        {devices.map(({ id, name }) => (
                            <Dropdown.Item key={id} id={id} textValue={name} onAction={() => pickMic(id)}>
                                <span className="truncate">{name}</span>
                                <Dropdown.ItemIndicator />
                            </Dropdown.Item>
                        ))}
                    </Dropdown.Menu>
                </Dropdown.Popover>
            </Dropdown>
            {choices ? (
                <MeetingSelect
                    ariaLabel="Transcript language"
                    value={language}
                    onChange={pickLanguage}
                    options={choices.map(({ key, label }) => ({ id: key, label }))}
                    triggerLabel={languageLabel}
                    triggerClassName="h-8 min-h-8"
                    selectedIcon={<Languages size={16} />}
                />
            ) : (
                <MeetingButton
                    size="sm"
                    ariaLabel={`Transcript language: ${languageLabel}`}
                    title="Open audio settings"
                    onPress={() => { void window.electronAPI?.openSettingsTab?.('audio'); }}
                >
                    <Languages size={16} /> {languageLabel}
                </MeetingButton>
            )}
        </div>
    );
};
