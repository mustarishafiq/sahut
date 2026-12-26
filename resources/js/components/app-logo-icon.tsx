import type { SVGAttributes } from 'react';

/**
 * A switchboard: four jacks, two patched together. The jacks take the number palette,
 * so the mark says "many numbers, one room".
 */
export default function AppLogoIcon(props: SVGAttributes<SVGElement>) {
    return (
        <svg {...props} viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
            <rect width="32" height="32" rx="9" fill="var(--foreground)" />
            <path
                d="M11 11 C 17 11, 15 21, 21 21"
                stroke="var(--background)"
                strokeOpacity="0.55"
                strokeWidth="1.8"
                fill="none"
                strokeLinecap="round"
            />
            <circle cx="11" cy="11" r="3.2" fill="var(--line-teal)" />
            <circle cx="21" cy="11" r="3.2" fill="var(--line-saffron)" />
            <circle cx="11" cy="21" r="3.2" fill="var(--line-rose)" />
            <circle cx="21" cy="21" r="3.2" fill="var(--line-cobalt)" />
        </svg>
    );
}
