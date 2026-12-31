import React, { useState, useEffect, useRef } from 'react';
import { MeetingButton, MeetingKbd } from '@meetingus/ui';
import { isRepresentableKey } from '../../utils/keyboardUtils';
import { useT } from '../../i18n';

interface KeyRecorderProps {
    currentKeys: string[];
    onSave: (keys: string[]) => void;
    className?: string;
}

export const KeyRecorder: React.FC<KeyRecorderProps> = ({ currentKeys, onSave, className }) => {
    const [isRecording, setIsRecording] = useState(false);
    const [recordedKeys, setRecordedKeys] = useState<string[]>([]);
    const inputRef = useRef<HTMLDivElement>(null);
    const t = useT();

    useEffect(() => {
        if (isRecording && inputRef.current) {
            inputRef.current.focus();
        }
    }, [isRecording]);

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (!isRecording) return;
        e.preventDefault();
        e.stopPropagation();

        const key = e.key;
        const code = e.code;
        const meta = e.metaKey;
        const ctrl = e.ctrlKey;
        const alt = e.altKey;
        const shift = e.shiftKey;

        // Ignore modifier key presses alone if possible, but we need to show them
        const modifiers = [];
        if (meta) modifiers.push('⌘');
        if (ctrl) modifiers.push('⌃');
        if (alt) modifiers.push('⌥');
        if (shift) modifiers.push('⇧');

        let mainKey = '';
        if (key !== 'Meta' && key !== 'Control' && key !== 'Alt' && key !== 'Shift') {
            if (code.startsWith('Key')) mainKey = key.toUpperCase();
            else if (code.startsWith('Digit')) mainKey = key;
            else if (code === 'Space') mainKey = 'Space';
            else if (key === 'Enter') mainKey = 'Enter';
            else if (key === 'Backspace') mainKey = 'Backspace';
            else if (key.startsWith('Arrow')) mainKey = key;
            else mainKey = key.toUpperCase();

            // Applied to the RESULT, not as a fallback branch: the Key*/Digit*
            // branches above hand back the layout's character, so on a non-US
            // layout they yield the composed glyph too (Option+4 -> "₹", and a
            // Cyrillic KeyA -> "ф"). Anything Electron cannot turn into an
            // accelerator is treated as if it were never pressed — recording
            // stays open and the existing bind stands. Letting it through would
            // collapse the combo to an empty accelerator, which is how "unbound"
            // is spelled, silently clearing the shortcut.
            if (!isRepresentableKey(mainKey)) mainKey = '';
        }

        if (mainKey) {
            setRecordedKeys([...modifiers, mainKey]);
            setIsRecording(false);
            onSave([...modifiers, mainKey]);
        } else {
            // Just modifiers pressed so far
            setRecordedKeys([...modifiers]);
        }
    };

    return (
        <div className={className}>
            {isRecording ? (
                <div
                    ref={inputRef}
                    tabIndex={0}
                    onKeyDown={handleKeyDown}
                    onBlur={() => setIsRecording(false)}
                    className="px-2 py-1 text-sm text-text-primary"
                >
                    {recordedKeys.length > 0 ? recordedKeys.join(' + ') : t('Press keys...')}
                </div>
            ) : (
                <MeetingButton
                    variant="ghost"
                    size="sm"
                    className="gap-1 px-1.5"
                    ariaLabel={currentKeys.length ? `${t('Record shortcut')}: ${currentKeys.join(' + ')}` : t('Record shortcut')}
                    onPress={() => { setRecordedKeys([]); setIsRecording(true); }}
                >
                    {currentKeys.map((k, i) => {
                        let displayKey = k;
                        if (k === 'ArrowUp') displayKey = '↑';
                        else if (k === 'ArrowDown') displayKey = '↓';
                        else if (k === 'ArrowLeft') displayKey = '←';
                        else if (k === 'ArrowRight') displayKey = '→';

                        return (
                            <MeetingKbd key={i}>{displayKey}</MeetingKbd>
                        );
                    })}
                    {!currentKeys.length && t('Set shortcut')}
                </MeetingButton>
            )}
        </div>
    );
};
