import type { SVGAttributes } from 'react';

/** A message with a reply arrow in it: someone called, someone answered. */
export default function AppLogoIcon(props: SVGAttributes<SVGElement>) {
    return (
        <svg {...props} viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
            <path
                d="M14 5h20a10 10 0 0 1 10 10v14a10 10 0 0 1-10 10H18l-9 6.5V38A10 10 0 0 1 4 29V15A10 10 0 0 1 14 5z"
                fill="var(--primary)"
            />
            <path
                d="M20 15l-7 7 7 7M13.5 22H27a7 7 0 0 1 7 7v1"
                fill="none"
                stroke="var(--primary-foreground)"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}
