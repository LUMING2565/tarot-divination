import type { MouseEvent, ReactNode } from 'react';

const paths = {
  spark: 'M12 2c0 5.5 4.5 10 10 10-5.5 0-10 4.5-10 10 0-5.5-4.5-10-10-10 5.5 0 10-4.5 10-10Z',
  star: 'm12 3 2.6 5.4 5.9.9-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.2 5.9-.9L12 3Z',
  close: 'm6 6 12 12M18 6 6 18',
  cards: 'M9 4h10a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm-2 0L4 5v14l3 1',
  shuffle: 'M3 7h4l10 10h4m-4-4 4 4-4 4M3 17h4l3-3m4-4 3-3h4m-4-4 4 4-4 4',
} as const;

export function Icon({ name = 'spark', size = 20 }: { name?: keyof typeof paths; size?: number }) {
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
