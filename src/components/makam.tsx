import Link from 'next/link';
import type { ReactNode } from 'react';
import { placeOf, type Quote } from '@/lib/principles';

/** A quotation with its source, line breaks kept (poetry is written with \n). */
export function SourcedQuote({ quote, className = 'makam-quote' }: { quote: Quote; className?: string }) {
  return <figure className={className}>
    <blockquote>{quote.text.split('\n').map((line, i) => <span key={i}>{line}</span>)}</blockquote>
    <figcaption>{quote.source}</figcaption>
  </figure>;
}

/**
 * Opening of a room: which principle it serves, its name, and one word from
 * the tradition. Pages do not describe themselves beyond this.
 */
export function MakamHeader({ room, title, children }: { room: string; title?: ReactNode; children?: ReactNode }) {
  const place = placeOf(room);
  if (!place) return <header className="makam-head"><h1>{title}</h1>{children}</header>;
  const { principle } = place;
  const quote = place.room?.quote ?? principle.quote;
  return <header className="makam-head">
    <Link href={`/${principle.slug}`} className="makam-eyebrow"><span>{principle.numeral}</span>{principle.name}</Link>
    <h1>{title ?? place.room?.title ?? principle.name}</h1>
    <SourcedQuote quote={quote} />
    {children}
  </header>;
}
