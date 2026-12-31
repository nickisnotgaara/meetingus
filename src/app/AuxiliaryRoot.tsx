import React from 'react';
import ErrorBoundary from './ErrorBoundary';
import { OverlayPillWindow, OverlayToggleWindow } from '../components/OverlayAuxWindows';

const CropperWindow = React.lazy(() => import('../components/Cropper'));
const SettingsPopup = React.lazy(() => import('../features/settings/SettingsPopup'));
const ModelSelectorWindow = React.lazy(() => import('../components/ModelSelectorWindow'));
const NotesWindow = React.lazy(() => import('../components/NotesWindow'));

/** Routes this root can serve. Keep in sync with LIGHT_ROUTES in main.tsx. */
export type AuxRoute =
  | 'overlay-pill'
  | 'overlay-toggle'
  | 'cropper'
  | 'settings'
  | 'model-selector'
  | 'notes';

const PanelShell: React.FC<{ context: string; className: string; children: React.ReactNode }> = ({
  context, className, children,
}) => (
  <ErrorBoundary context={context}>
    <div className={className} data-interface-theme="meetingus">
      <React.Suspense fallback={<div className="h-full w-full" />}>
        {children}
      </React.Suspense>
    </div>
  </ErrorBoundary>
);

const AuxRoot: React.FC<{ route: AuxRoute }> = ({ route }) => {
  if (route === 'cropper') {
    return (
      <ErrorBoundary context="Cropper">
        <React.Suspense fallback={<div className="w-screen h-screen bg-transparent" />}>
          <CropperWindow />
        </React.Suspense>
      </ErrorBoundary>
    );
  }

  if (route === 'settings') {
    return (
      <PanelShell context="SettingsPopup" className="h-full min-h-0 w-full">
        <SettingsPopup />
      </PanelShell>
    );
  }

  if (route === 'model-selector') {
    return (
      <PanelShell context="ModelSelector" className="h-full min-h-0 w-full overflow-hidden">
        <ModelSelectorWindow />
      </PanelShell>
    );
  }

  if (route === 'notes') {
    return (
      <PanelShell context="NotesWindow" className="h-full min-h-0 w-full overflow-hidden">
        <NotesWindow />
      </PanelShell>
    );
  }

  if (route === 'overlay-pill') {
    return (
      <ErrorBoundary context="OverlayPill">
        <OverlayPillWindow />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary context="OverlayToggle">
      <OverlayToggleWindow />
    </ErrorBoundary>
  );
};

export default AuxRoot;
