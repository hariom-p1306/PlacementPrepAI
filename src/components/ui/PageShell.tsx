import type { ReactNode } from "react";

type PageShellProps = {
  children: ReactNode;
  className?: string;
  maxWidth?: "4xl" | "5xl" | "6xl" | "7xl";
};

const maxWidths = {
  "4xl": "max-w-4xl",
  "5xl": "max-w-5xl",
  "6xl": "max-w-6xl",
  "7xl": "max-w-7xl",
};

export function PageShell({
  children,
  className = "",
  maxWidth = "7xl",
}: PageShellProps) {
  return (
    <main className={`min-h-screen px-4 py-8 sm:px-6 md:px-8 md:py-10 ${className}`}>
      <div className={`${maxWidths[maxWidth]} mx-auto`}>{children}</div>
    </main>
  );
}
