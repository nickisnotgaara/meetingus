import React from 'react';
import { CircleAlert, TriangleAlert, X } from 'lucide-react';
import './OverlayBanner.css';
import { Card, MeetingButton } from '@meetingus/ui';

export type OverlayBannerButtonVariant = 'primary' | 'secondary';

export type OverlayBannerButtonProps = Omit<React.ComponentProps<typeof MeetingButton>, 'variant' | 'size'> & {
  variant?: OverlayBannerButtonVariant;
} & Partial<Record<`data-${string}`, string>>;

export const OverlayBannerButton: React.FC<OverlayBannerButtonProps> = ({
  variant = 'secondary',
  className = '',
  type = 'button',
  children,
  ...rest
}) => (
  <MeetingButton
    {...rest}
    type={type}
    size="sm"
    variant={variant === 'primary' ? 'primary' : 'secondary'}
    className={`ov-banner-btn ${className}`.trim()}
  >
    {children}
  </MeetingButton>
);

export type OverlayBannerTone = 'warning' | 'error' | 'ok' | 'guide';

export interface OverlayBannerProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  tone?: OverlayBannerTone;
  icon?: React.ReactNode;
  title?: React.ReactNode;
  message?: React.ReactNode;
  messageTooltip?: string;
  actions?: React.ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
  dismissButtonProps?: React.ButtonHTMLAttributes<HTMLButtonElement> &
    Partial<Record<`data-${string}`, string>>;
}

export const OverlayBanner: React.FC<OverlayBannerProps> = ({
  tone = 'warning',
  icon,
  title,
  message,
  messageTooltip,
  actions,
  onDismiss,
  dismissLabel,
  dismissButtonProps,
  className = '',
  ...rest
}) => (
  <Card
    role={tone === 'error' ? 'alert' : 'status'}
    data-tone={tone}
    className={`ov-banner no-drag ${className}`.trim()}
    {...rest}
  >
    <span className="ov-banner-mark" aria-hidden="true">
      {icon ?? (tone === 'error' ? <CircleAlert size={17} strokeWidth={2} /> : <TriangleAlert size={17} strokeWidth={2} />)}
    </span>
    <div className="ov-banner-copy">
      {title ? <p className="ov-banner-title">{title}</p> : null}
      {message ? (
        <p
          className={`ov-banner-message ${title ? '' : 'ov-banner-message--lead'}`.trim()}
          title={messageTooltip}
        >
          {message}
        </p>
      ) : null}
    </div>
    {(actions || onDismiss) && (
      <div className="ov-banner-actions">
        {actions}
        {onDismiss && (
          <MeetingButton
            type="button"
            variant="icon"
            size="sm"
            onClick={onDismiss}
            className="ov-banner-dismiss"
            title={dismissLabel}
            aria-label={dismissLabel}
            {...dismissButtonProps}
          >
            <X size={14} aria-hidden="true" />
          </MeetingButton>
        )}
      </div>
    )}
  </Card>
);

export default OverlayBanner;
