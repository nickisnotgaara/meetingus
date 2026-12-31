import type { ComponentProps, ComponentPropsWithRef, ReactNode } from 'react';
import {
    Button, Checkbox, Input, Label, ListBox, Select, Slider, Switch, TextArea,
} from '@heroui/react';

export { ButtonGroup, Card, Dropdown, EmptyState, Modal, Separator, Tabs } from '@heroui/react';
export { Kbd as MeetingKbd, Chip as MeetingChip } from '@heroui/react';

type ButtonPressEvent = Parameters<NonNullable<ComponentProps<typeof Button>['onPress']>>[0];

type ButtonProps = Omit<ComponentProps<typeof Button>, keyof ComponentPropsWithRef<'button'> | 'variant' | 'size' | 'onPress' | 'value'>
    & Omit<ComponentPropsWithRef<'button'>, 'size' | 'onClick'> & {
    variant?: 'primary' | 'secondary' | 'ghost' | 'soft' | 'danger' | 'icon';
    size?: 'sm' | 'md' | 'lg';
    active?: boolean;
    ariaLabel?: string;
    tooltip?: string;
    title?: string;
    testId?: string;
    dataGuide?: string;
    disabled?: boolean;
    role?: ComponentPropsWithRef<'button'>['role'];
    tabIndex?: number;
    'aria-checked'?: ComponentPropsWithRef<'button'>['aria-checked'];
    onPress?: (event: ButtonPressEvent) => void;
    onClick?: ComponentPropsWithRef<'button'>['onClick'];
};

export function MeetingButton({
    variant = 'secondary', active, ariaLabel, tooltip, testId, dataGuide, size,
    title, isIconOnly, disabled, isDisabled, onClick, onPress, onFocus, onBlur, tabIndex, role,
    value, type, 'aria-label': nativeLabel, ...props
}: ButtonProps) {
    // Capture keeps native-button event semantics for existing onClick callers;
    // React Aria filters onClick itself and routes activation through onPress.
    return (
        <Button
            {...props}
            aria-label={nativeLabel ?? ariaLabel ?? tooltip}
            data-active={active || undefined}
            data-guide={dataGuide}
            data-testid={testId}
            isDisabled={disabled ?? isDisabled}
            onClickCapture={onClick}
            onPress={onPress}
            isIconOnly={isIconOnly ?? variant === 'icon'}
            size={size}
            render={(domProps) => <button
                {...domProps}
                title={title ?? tooltip ?? domProps.title}
                role={role ?? domProps.role}
                tabIndex={tabIndex ?? domProps.tabIndex}
                type={type ?? domProps.type}
                value={value ?? domProps.value}
                onFocus={(event) => { domProps.onFocus?.(event); onFocus?.(event); }}
                onBlur={(event) => { domProps.onBlur?.(event); onBlur?.(event); }}
            />}
            variant={variant === 'icon' || variant === 'ghost' ? 'ghost' : variant === 'soft' ? 'secondary' : variant}
        />
    );
}

export function MeetingInput(props: ComponentPropsWithRef<'input'>) {
    return <Input {...props} />;
}

export function MeetingTextArea(props: ComponentPropsWithRef<'textarea'>) {
    return <TextArea {...props} />;
}

type ToggleProps = {
    checked: boolean;
    label: string;
    onChange: (checked: boolean) => void;
    className?: string;
    disabled?: boolean;
    softDisabled?: boolean;
    title?: string;
    icon?: ReactNode;
    showLabel?: boolean;
};

export function MeetingSwitch({ checked, label, onChange, className, disabled, softDisabled, title, icon, showLabel }: ToggleProps) {
    return (
        <Switch className={className} isSelected={checked} isDisabled={disabled} onChange={onChange}>
            <Switch.Content
                className="meetingus-toggle-content"
                aria-disabled={softDisabled || undefined}
                aria-label={label}
                render={title ? (domProps) => <label {...domProps} title={title} /> : undefined}
            >
                {icon && <span aria-hidden="true">{icon}</span>}
                {showLabel && <Label>{label}</Label>}
                <Switch.Control><Switch.Thumb /></Switch.Control>
            </Switch.Content>
        </Switch>
    );
}

export function PrivacySwitch(props: ToggleProps) {
    return <MeetingSwitch {...props} showLabel className="meetingus-privacy-switch" />;
}

export function QuickSetting(props: ToggleProps) {
    return <MeetingSwitch {...props} showLabel className={`meetingus-quick-setting ${props.className ?? ''}`} />;
}

export function MeetingCheckbox({ children, ...props }: Omit<ComponentProps<typeof Checkbox>, 'children'> & { children?: ReactNode }) {
    return (
        <Checkbox {...props}>
            <Checkbox.Content>
                <Checkbox.Control><Checkbox.Indicator /></Checkbox.Control>
                <Label>{children}</Label>
            </Checkbox.Content>
        </Checkbox>
    );
}

type SelectOption = {
    id: string;
    label: string;
    description?: ReactNode;
    icon?: ReactNode;
    badge?: ReactNode;
};

type SelectProps = {
    ariaLabel: string;
    value: string;
    options: readonly SelectOption[];
    onChange: (value: string) => void;
    isDisabled?: boolean;
    className?: string;
    triggerClassName?: string;
    popoverClassName?: string;
    triggerLabel?: ReactNode;
    selectedIcon?: ReactNode;
    placeholder?: string;
    title?: string;
};

export function MeetingSelect({
    ariaLabel, value, options, onChange, isDisabled, className, triggerClassName,
    popoverClassName, triggerLabel, selectedIcon, placeholder, title,
}: SelectProps) {
    const selected = options.find((option) => option.id === value);
    return (
        <Select
            aria-label={ariaLabel}
            className={className}
            isDisabled={isDisabled}
            placeholder={placeholder}
            value={value || null}
            onChange={(key) => { if (typeof key === 'string') onChange(key); }}
        >
            <Select.Trigger
                className={triggerClassName}
                render={title ? (domProps) => <button {...domProps} title={title} /> : undefined}
            >
                {selectedIcon ?? selected?.icon}
                <Select.Value>{() => triggerLabel ?? selected?.label ?? placeholder}</Select.Value>
                <Select.Indicator />
            </Select.Trigger>
            <Select.Popover className={`meetingus-select-popover ${popoverClassName ?? ''}`}>
                <ListBox>
                    {options.map(({ id, label, description, icon, badge }) => (
                        <ListBox.Item id={id} key={id} textValue={label}>
                            {icon}
                            <div><Label>{label}</Label>{description && <div>{description}</div>}</div>
                            {badge}
                            <ListBox.ItemIndicator />
                        </ListBox.Item>
                    ))}
                </ListBox>
            </Select.Popover>
        </Select>
    );
}

type SliderProps = {
    className?: string;
    label: string;
    value: number;
    min: number;
    max: number;
    step: number;
    onChange: (value: number) => void;
    formatValue: (value: number) => string;
};

export function MeetingSlider({ className, label, value, min, max, step, onChange, formatValue }: SliderProps) {
    return (
        <Slider
            className={className}
            value={value}
            minValue={min}
            maxValue={max}
            step={step}
            onChange={(next) => { if (typeof next === 'number') onChange(next); }}
        >
            <div className="meetingus-slider-header">
                <Label>{label}</Label>
                <Slider.Output>{({ state }) => formatValue(state.values[0])}</Slider.Output>
            </div>
            <Slider.Track><Slider.Fill /><Slider.Thumb /></Slider.Track>
        </Slider>
    );
}

