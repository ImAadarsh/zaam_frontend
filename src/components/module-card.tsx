'use client';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';

export function ModuleCard(props: { href: string; title: string; description: string; Icon: any; featured?: boolean }) {
  const { href, title, description, Icon } = props;

  return (
    <Link
      href={href}
      className="group relative flex h-full flex-col rounded-2xl border border-border bg-card p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-zaam-500/30 hover:shadow-elev-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-start justify-between">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/60 text-foreground/80 transition-colors duration-200 group-hover:border-zaam-500/20 group-hover:bg-zaam-50 group-hover:text-primary">
          <Icon size={19} strokeWidth={1.8} />
        </span>
        <ArrowUpRight
          size={17}
          className="text-muted-foreground/50 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary"
        />
      </div>
      <h3 className="mt-4 text-[15px] font-semibold tracking-tight text-foreground">{title}</h3>
      <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">{description}</p>
    </Link>
  );
}
