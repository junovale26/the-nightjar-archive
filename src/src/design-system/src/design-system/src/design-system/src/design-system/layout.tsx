
import type { HTMLAttributes, ReactNode } from "react";

/* ----------------------------------------
   SITE SHELL
   Main centred site wrapper
---------------------------------------- */

type SiteShellProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
};

export function SiteShell({
  children,
  className = "",
  ...props
}: SiteShellProps) {
  return (
    <div
      className={`na-site-shell ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}

/* ----------------------------------------
   PAGE CONTAINER
---------------------------------------- */

type ContainerProps = HTMLAttributes<HTMLDivElement> & {
  width?: "default" | "wide" | "reading" | "full";
};

export function Container({
  width = "default",
  children,
  className = "",
  ...props
}: ContainerProps) {
  return (
    <div
      className={`na-container na-container--${width} ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}

/* ----------------------------------------
   PAGE SECTION
---------------------------------------- */

type SectionProps = HTMLAttributes<HTMLElement> & {
  title?: string;
  description?: string;
  children: ReactNode;
};

export function Section({
  title,
  description,
  children,
  className = "",
  ...props
}: SectionProps) {
  return (
    <section
      className={`na-section ${className}`.trim()}
      {...props}
    >
      {(title || description) && (
        <header className="na-section__header">
          {title && <h2 className="na-section__title">{title}</h2>}
          {description && (
            <p className="na-section__description">{description}</p>
          )}
        </header>
      )}

      {children}
    </section>
  );
}

/* ----------------------------------------
   STACK
   Vertically arranged content
---------------------------------------- */

type StackProps = HTMLAttributes<HTMLDivElement> & {
  gap?: "none" | "small" | "medium" | "large";
  children: ReactNode;
};

export function Stack({
  gap = "medium",
  children,
  className = "",
  ...props
}: StackProps) {
  return (
    <div
      className={`na-stack na-stack--${gap} ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}

/* ----------------------------------------
   CLUSTER
   Wrapping horizontal content
---------------------------------------- */

type ClusterProps = HTMLAttributes<HTMLDivElement> & {
  gap?: "small" | "medium" | "large";
  children: ReactNode;
};

export function Cluster({
  gap = "medium",
  children,
  className = "",
  ...props
}: ClusterProps) {
  return (
    <div
      className={`na-cluster na-cluster--${gap} ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}

/* ----------------------------------------
   GRID
---------------------------------------- */

type GridProps = HTMLAttributes<HTMLDivElement> & {
  columns?: 1 | 2 | 3 | 4;
  gap?: "small" | "medium" | "large";
  children: ReactNode;
};

export function Grid({
  columns = 2,
  gap = "medium",
  children,
  className = "",
  ...props
}: GridProps) {
  return (
    <div
      className={`na-grid na-grid--${columns} na-grid-gap--${gap} ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}
