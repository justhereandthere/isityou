import type { ReactNode } from "react";

const svg = (children: ReactNode) => (
  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export const Check = () => svg(<path d="m5 12.5 4.5 4.5L19 7.5" />);
export const Cross = () => svg(<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />);
export const Clock = () => svg(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>);
export const Question = () => svg(<><path d="M9.2 9a3 3 0 1 1 4.2 2.8c-.9.4-1.4 1.1-1.4 2v.7" /><path d="M12 17.6h.01" /></>);
