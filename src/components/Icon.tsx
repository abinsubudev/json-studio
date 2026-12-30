const PATHS = {
    chevron: "M9 6l6 6-6 6",
    down: "M6 9l6 6 6-6",
    up: "M6 15l6-6 6 6",
    left: "M15 6l-6 6 6 6",
    copy: "M9 9h11v11H9zM15 9V4H4v11h5",
    download: "M12 4v11M7 11l5 5 5-5M5 20h14",
    folder: "M3 6h6l2 3h10v11H3zM3 10h18",
    file: "M6 3h8l5 5v13H6zM14 3v5h5",
    search: "M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15.5 15.5L20 20",
    edit: "M5 19l1-4L16 5l3 3L9 18z",
    trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
    swap: "M4 8h16l-4-4M20 16H4l4 4",
    convert: "M20 12a8 8 0 1 1-2.6-5.9M20 3v5h-5",
    warning: "M12 4l9 16H3zM12 10v4M12 17v.5",
    check: "M5 12.5l4.5 4.5L19 7.5",
    openAll: "M7 9l5-5 5 5M7 15l5 5 5-5",
    closeAll: "M7 4l5 5 5-5M7 20l5-5 5 5",
    back: "M10 6l-6 6 6 6M4 12h16",
    link: "M9 5H5v14h14v-4M13 5h6v6M19 5l-9 9",
    paste: "M9 5H6v15h12V5h-3M9 3h6v4H9z",
    code: "M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14",
    format: "M4 5h16M4 10h10M4 15h16M4 20h10",
    minify: "M4 12h16M12 3v6M9 6.5L12 9l3-2.5M12 21v-6M9 17.5l3-2.5 3 2.5",
    table: "M4 4h16v16H4zM4 9.5h16M4 14.8h16M9.5 9.5V20M14.8 9.5V20",
    list: "M9 6h11M9 12h11M9 18h11M4 6h.5M4 12h.5M4 18h.5",
    tree: "M5 4v13h5M5 9h5M10 6.5h9v5h-9zM10 14.5h9v5h-9z",
    map: "M4 4h9v9H4zM16 4h4v9h-4zM4 16h5v4H4zM12 16h8v4h-8z",
    expand: "M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7",
    shrink: "M20 10h-6V4M14 10l6-6M4 14h6v6M10 14l-6 6",
    moon: "M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z",
    sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3L7 7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7",
    info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5.5M12 7.5v.5",
    help: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 16.5v.5",
    bolt: "M13 3L5 14h6l-1 7 8-11h-6z",
    chart: "M5 20v-8M10 20V4M15 20v-6M20 20V9",
    filter: "M4 5h16l-6 8v6l-4-2v-4z",
    close: "M6 6l12 12M18 6L6 18",
    sort: "M7 4v16M4 17l3 3 3-3M13 6h8M13 12h6M13 18h4",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
    return (
        <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={PATHS[name]} />
        </svg>
    );
}

// The round tick used wherever something is fine
export const Tick = () => (
    <svg className="tick" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="10" /><path d="M5.8 10.4l2.8 2.8 5.6-6" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
