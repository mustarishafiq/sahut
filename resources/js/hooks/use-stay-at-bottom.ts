import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

/**
 * Keeps a thread at its newest message: when one arrives, and when pictures or fonts that load late
 * make it taller. Someone who has scrolled up to read is left where they are.
 */
export function useStayAtBottom(last: string) {
    const scroller = useRef<HTMLDivElement>(null);
    const atBottom = useRef(true);
    const follow = useCallback(() => {
        const el = scroller.current;

        if (el && atBottom.current) {
            el.scrollTop = el.scrollHeight;
        }
    }, []);

    useLayoutEffect(follow, [last, follow]);

    useEffect(() => {
        const el = scroller.current;

        if (!el?.firstElementChild) {
            return;
        }

        const watch = new ResizeObserver(follow);
        watch.observe(el);
        watch.observe(el.firstElementChild);

        return () => watch.disconnect();
    }, [follow]);

    const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
        const el = e.currentTarget;
        atBottom.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    };

    return { scroller, atBottom, onScroll };
}
