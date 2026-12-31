import type { ReactNode } from "react";

type CardProps = {
  children: ReactNode;
  className?: string;
};

export const Card = ({ children, className = "" }: CardProps) => {
  return (
    <div
      className={`bg-gray-900 border border-gray-800 rounded-2xl p-6 shadow-xl shadow-black/20 ${className}`}
    >
      {children}
    </div>
  );
};
