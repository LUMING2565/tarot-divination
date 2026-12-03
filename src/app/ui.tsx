import type { MouseEvent, ReactNode } from 'react';

const paths = {
  spark: 'M12 2c0 5.5 4.5 10 10 10-5.5 0-10 4.5-10 10 0-5.5-4.5-10-10-10 5.5 0 10-4.5 10-10Z',
  star: 'm12 3 2.6 5.4 5.9.9-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.2 5.9-.9L12 3Z',
  close: 'm6 6 12 12M18 6 6 18',
  cards: 'M9 4h10a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm-2 0L4 5v14l3 1',
  shuffle: 'M3 7h4l10 10h4m-4-4 4 4-4 4M3 17h4l3-3m4-4 3-3h4m-4-4 4 4-4 4',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  moon: 'M20.8 14.1A8.9 8.9 0 0 1 9.9 3.2 8.9 8.9 0 1 0 20.8 14.1ZM18 4v4m-2-2h4',
  chain: 'M10 14l4-4m-7 6 2-2m6-4 2-2M8.6 8.6 10 7.2a4.8 4.8 0 1 1 6.8 6.8l-1.4 1.4M15.4 15.4 14 16.8a4.8 4.8 0 1 1-6.8-6.8l1.4-1.4',
  compass: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm4 5-2.4 5.6L8 16l2.4-5.6L16 8Z',
  sprout: 'M12 21v-8m0 3C6 16 3 13 3 7c5.5 0 9 2.7 9 8m0-2c0-5.5 3.5-9 9-9 0 5.5-3.5 9-9 9',
  heart: 'M20.8 6.2c-2.1-2.1-5.4-1.8-7.3.1L12 7.8l-1.5-1.5C8.6 4.4 5.3 4.1 3.2 6.2c-2 2-1.7 5.4.4 7.5L12 21l8.4-7.3c2.1-2.1 2.4-5.5.4-7.5Z',
  chat: 'M20 3H4a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h3v3l4.5-3H20a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1ZM7 10h.01m4.99 0h.01m4.99 0h.01',
  bookmark: 'M6 4h12a1 1 0 0 1 1 1v15l-7-4-7 4V5a1 1 0 0 1 1-1ZM9 9h6',
  puzzle: 'M4 7h4a2.7 2.7 0 1 1 5 0h4v4a2.7 2.7 0 1 1 0 5v4H4v-4a2.7 2.7 0 1 0 0-5V7Z',
  focus: 'M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4m-4-11a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  wave: 'M3 15c3 0 3-6 6-6s3 6 6 6 3-6 6-6M3 20c3 0 3-3 6-3s3 3 6 3 3-3 6-3',
  flag: 'M5 21V4m0 1c4.9-4 8.1 4 14 0v9c-5.9 4-9.1-4-14 0',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-2.7-11a2.7 2.7 0 1 1 4.2 2.2c-.8.5-1.5 1-1.5 2.3m0 2.5h.01',
  chevron: 'm6 9 6 6 6-6',
  copy: 'M8 8h12v12H8zM16 8V4H4v12h4',
  download: 'M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4',
  share: 'M7 12h-2v8h14v-8h-2M12 15V3m-4 4 4-4 4 4',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2',
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name = 'spark', size = 20 }: { name?: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}

export type Navigate = (pathname: string) => void;

export function Link({ href, onNavigate, className, children, current }: {
  href: string;
  onNavigate: Navigate;
  className?: string;
  children: ReactNode;
  current?: boolean;
}) {
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate(href);
  }

  return <a href={href} onClick={follow} className={className} aria-current={current ? 'page' : undefined}>{children}</a>;
}

export function Heading({ title, description }: { title: string; description?: string }) {
  return <div className="page-heading"><h1>{title}</h1>{description && <p>{description}</p>}</div>;
}

export function Notice({ children, type = 'normal' }: { children: ReactNode; type?: 'normal' | 'error' | 'success' }) {
  return <div className={'notice ' + type} role={type === 'error' ? 'alert' : 'status'}>{children}</div>;
}
