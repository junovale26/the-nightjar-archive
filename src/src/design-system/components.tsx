
import type {
  ButtonHTMLAttributes,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

/* ----------------------------------------
   BUTTON
---------------------------------------- */

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "outline" | "text";
};

export function Button({
  variant = "primary",
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={`na-component na-button na-button--${variant} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}

/* ----------------------------------------
   CARD
---------------------------------------- */

type CardProps = HTMLAttributes<HTMLDivElement> & {
  title?: string;
  header?: ReactNode;
  footer?: ReactNode;
};

export function Card({
  title,
  header,
  footer,
  className = "",
  children,
  ...props
}: CardProps) {
  return (
    <section
      className={`na-component na-card ${className}`.trim()}
      {...props}
    >
      {(title || header) && (
        <div className="na-card__header">
          {header ?? <h2 className="na-card__title">{title}</h2>}
        </div>
      )}

      <div className="na-card__body">{children}</div>

      {footer && <div className="na-card__footer">{footer}</div>}
    </section>
  );
}

/* ----------------------------------------
   PANEL
---------------------------------------- */

type PanelProps = HTMLAttributes<HTMLDivElement> & {
  variant?: "default" | "plain" | "bordered";
};

export function Panel({
  variant = "default",
  className = "",
  children,
  ...props
}: PanelProps) {
  return (
    <div
      className={`na-component na-panel na-panel--${variant} ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}

/* ----------------------------------------
   BADGE
---------------------------------------- */

type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  variant?: "default" | "success" | "warning" | "danger" | "neutral";
};

export function Badge({
  variant = "default",
  className = "",
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={`na-component na-badge na-badge--${variant} ${className}`.trim()}
      {...props}
    >
      {children}
    </span>
  );
}

/* ----------------------------------------
   FIELD LABEL
---------------------------------------- */

type FieldProps = {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  children: ReactNode;
};

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: FieldProps) {
  return (
    <div className="na-component na-field">
      <label className="na-label" htmlFor={htmlFor}>
        {label}
      </label>

      {children}

      {error ? (
        <span className="na-field__hint" role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="na-field__hint">{hint}</span>
      ) : null}
    </div>
  );
}

/* ----------------------------------------
   INPUT
---------------------------------------- */

export function Input({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`na-component na-input ${className}`.trim()}
      {...props}
    />
  );
}

/* ----------------------------------------
   SELECT
---------------------------------------- */

export function Select({
  className = "",
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`na-component na-select ${className}`.trim()}
      {...props}
    >
      {children}
    </select>
  );
}

/* ----------------------------------------
   TEXTAREA
---------------------------------------- */

export function Textarea({
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`na-component na-textarea ${className}`.trim()}
      {...props}
    />
  );
}

/* ----------------------------------------
   DIVIDER
---------------------------------------- */

export function Divider({
  className = "",
  ...props
}: HTMLAttributes<HTMLHRElement>) {
  return (
    <hr
      className={`na-component na-divider ${className}`.trim()}
      {...props}
    />
  );
}
