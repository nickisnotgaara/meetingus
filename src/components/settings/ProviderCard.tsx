import React, { useEffect, useRef, useState } from 'react';
import { useT } from '../../i18n';
import { AlertCircle, Check, ExternalLink, Loader2, Trash2 } from 'lucide-react';
import { ModelList, ProviderMark } from './AIProvidersSettings';
import { isOptInModelProvider } from '../../utils/modelUtils';
import { Card, MeetingButton, MeetingInput, MeetingSwitch } from '@meetingus/ui';

interface FetchedModel {
    id: string;
    label: string;
}

interface ProviderCardProps {
    providerId: 'gemini' | 'groq' | 'openai' | 'claude' | 'deepseek' | 'minimax' | 'vercel' | 'nvidia_nim' | 'openrouter' | 'opencode';
    isDisabled?: boolean;
    onToggleDisabled?: (enabled: boolean) => void;
    selectableModels?: { id: string; label: string }[];
    enabledModels?: string[];
    onToggleModel?: (modelId: string) => void;
    onBulkToggleModels?: (ids: string[], enable: boolean) => void;
    onResetModels?: () => void;
    modelSaveError?: boolean;
    onSetDefaultModel?: (modelId: string) => void;
    hasCatalog?: boolean;
    fetchedAt?: number;
    providerName: string;
    apiKey: string;
    preferredModel?: string;
    hasStoredKey: boolean;
    onKeyChange: (key: string) => void;
    onSaveKey: () => Promise<void>;
    onRemoveKey: () => void;
    onTestConnection: () => void;
    testStatus: 'idle' | 'testing' | 'success' | 'error';
    testError?: string;
    keyWriteError?: string;
    savingStatus: boolean;
    savedStatus: boolean;
    keyPlaceholder: string;
    keyUrl: string;
    onPreferredModelChange?: (modelId: string) => void;
    extraControls?: React.ReactNode;
}

export const ProviderCard: React.FC<ProviderCardProps> = ({
    providerId,
    isDisabled = false,
    onToggleDisabled,
    selectableModels,
    enabledModels,
    onToggleModel,
    onBulkToggleModels,
    onResetModels,
    modelSaveError,
    onSetDefaultModel,
    hasCatalog,
    fetchedAt,
    providerName,
    apiKey,
    preferredModel,
    hasStoredKey,
    onKeyChange,
    onSaveKey,
    onRemoveKey,
    onTestConnection,
    testStatus,
    testError,
    keyWriteError,
    savingStatus,
    savedStatus,
    keyPlaceholder,
    keyUrl,
    onPreferredModelChange,
    extraControls,
}) => {
    const t = useT();
    const [isFetching, setIsFetching] = useState(false);
    const [fetchError, setFetchError] = useState<string | null>(null);
    const [selectedModel, setSelectedModel] = useState(preferredModel || '');
    const savedRef = useRef(savedStatus);
    const savingRef = useRef(savingStatus);
    savedRef.current = savedStatus;
    savingRef.current = savingStatus;

    // Auto-save after typing stops; the Save button still saves immediately.
    useEffect(() => {
        if (!apiKey.trim()) return;
        const timer = setTimeout(() => {
            if (!savedRef.current && !savingRef.current) onSaveKey().catch(console.error);
        }, 5000);
        return () => clearTimeout(timer);
    }, [apiKey]);

    useEffect(() => {
        if (preferredModel) setSelectedModel(preferredModel);
    }, [preferredModel]);

    const handleFetchModels = async () => {
        setIsFetching(true);
        setFetchError(null);
        try {
            const result = await window.electronAPI?.fetchProviderModels(providerId, apiKey.trim() || '');
            if (result?.success && result.models) {
                if (result.models.length > 0 && !isOptInModelProvider(providerId)) {
                    const existsInList = result.models.some((m: FetchedModel) => m.id === selectedModel);
                    if (!existsInList && !selectedModel && !preferredModel) {
                        const firstModel = result.models[0].id;
                        setSelectedModel(firstModel);
                        await window.electronAPI?.setProviderPreferredModel(providerId, firstModel);
                        onPreferredModelChange?.(firstModel);
                    }
                }
            } else {
                setFetchError(result?.error || 'Failed to fetch models');
            }
        } catch (error: any) {
            setFetchError(error?.message || 'Failed to fetch models');
        } finally {
            setIsFetching(false);
        }
    };

    const note = keyWriteError || testError || (fetchError ? `${t('Model fetch error:')} ${fetchError}` : '');

    return (
        <Card className="gap-4 p-4">
            <div className="flex items-center gap-3">
                <ProviderMark provider={providerId} name={providerName} />
                <h4 className="min-w-0 flex-1 truncate text-sm font-medium text-text-primary">{providerName}</h4>
                <div className="flex shrink-0 items-center gap-1.5">
                    <MeetingButton
                        variant="ghost"
                        size="sm"
                        isIconOnly
                        ariaLabel={`${t('Get API key')}: ${providerName}`}
                        title={t('Get API key')}
                        onPress={() => window.electronAPI?.openExternal(keyUrl)}
                    >
                        <ExternalLink size={14} aria-hidden="true" />
                    </MeetingButton>
                    {hasStoredKey && onToggleDisabled && (
                        <MeetingSwitch
                            checked={!isDisabled}
                            label={`${isDisabled ? t('Enable') : t('Disable')} ${providerName}`}
                            title={isDisabled ? t('Enable provider') : t('Disable provider')}
                            onChange={() => onToggleDisabled(isDisabled)}
                        />
                    )}
                </div>
            </div>

            <div className="flex items-center gap-2">
                <MeetingInput
                    type="password"
                    value={apiKey}
                    onChange={(event) => onKeyChange(event.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                    aria-label={`${providerName} ${t('API key')}`}
                    placeholder={hasStoredKey ? '••••••••••••' : keyPlaceholder}
                    className="min-w-0 flex-1"
                />
                <MeetingButton
                    variant="primary"
                    size="sm"
                    className="min-w-20"
                    isDisabled={savingStatus || !apiKey.trim()}
                    onClick={onSaveKey}
                >
                    {savingStatus
                        ? <><Loader2 size={12} className="animate-spin" aria-hidden="true" />{t('Saving…')}</>
                        : savedStatus
                            ? <><Check size={12} aria-hidden="true" />{t('Saved')}</>
                            : t('Save')}
                </MeetingButton>
                {hasStoredKey && (
                    <MeetingButton
                        variant="ghost"
                        size="sm"
                        isIconOnly
                        ariaLabel={t('Remove API key')}
                        title={t('Remove API key')}
                        onClick={onRemoveKey}
                    >
                        <Trash2 size={14} aria-hidden="true" />
                    </MeetingButton>
                )}
            </div>

            {extraControls}

            {hasStoredKey && (
                <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <MeetingButton
                            variant="secondary"
                            size="sm"
                            isDisabled={testStatus === 'testing'}
                            title={testError || t('Test connection')}
                            onClick={onTestConnection}
                        >
                            {testStatus === 'testing'
                                ? <><Loader2 size={12} className="animate-spin" aria-hidden="true" />{t('Testing…')}</>
                                : testStatus === 'success'
                                    ? <><Check size={12} aria-hidden="true" />{t('Connected')}</>
                                    : testStatus === 'error'
                                        ? <><AlertCircle size={12} aria-hidden="true" />{t('Test failed')}</>
                                        : t('Test connection')}
                        </MeetingButton>
                    </div>

                    {!isDisabled && onToggleModel && selectableModels && selectableModels.length >= 1 && (
                        <ModelList
                            optIn={isOptInModelProvider(providerId)}
                            visionControl
                            models={selectableModels}
                            enabled={enabledModels || []}
                            onToggle={onToggleModel}
                            onBulkToggle={onBulkToggleModels}
                            onReset={onResetModels || (() => {})}
                            defaultId={selectedModel || preferredModel}
                            onSetDefault={onSetDefaultModel}
                            error={modelSaveError ? 'save-failed' : null}
                            refreshing={isFetching}
                            onRefresh={handleFetchModels}
                            onFirstOpen={() => {
                                if (hasStoredKey && !hasCatalog) void handleFetchModels();
                            }}
                            lastFetchedAt={fetchedAt}
                        />
                    )}
                </div>
            )}

            {note && (
                <p role="alert" className="text-xs text-red-400">{note}</p>
            )}
        </Card>
    );
};
