import type { SVGProps } from 'react';

export const ZenithIcon = (props: SVGProps<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" />
    <path d="M16 8c-2 2-3 3.5-3 5.5s1 3.5 3 5.5" />
    <path d="M8 8c2 2 3 3.5 3 5.5s-1 3.5-3 5.5" />
  </svg>
);
