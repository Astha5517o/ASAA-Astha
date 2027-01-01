import React from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  leading?: React.ReactNode;
  actions?: React.ReactNode;
}

export function PageHeader({ title, subtitle, leading, actions }: PageHeaderProps) {
  return (
    <header className="px-5 md:px-10 pt-5 md:pt-8 pb-4 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        {leading}
        <div className="min-w-0">
          <h1 className="font-headline text-[24px] leading-[30px] md:text-[30px] md:leading-[36px] tracking-[-0.3px] font-extrabold text-on-surface truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="font-body text-[12px] md:text-[13px] text-secondary-text truncate mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex items-center gap-2 shrink-0">
          {actions}
        </div>
      )}
    </header>
  );
}
