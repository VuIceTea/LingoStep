'use client';
import { useState, useEffect } from 'react';
import './offers.css';
type Offer = {
  id: string;
  slug: string;
  title: string;
  cover: string | null;
  price: number;
  amount: number;
  name: string;
  kind: string;
  end: string;
  remaining: number;
};
type Live = Offer & { seconds: number };
const money = (n: number) => n.toLocaleString('vi-VN') + ' ₫';
export function useOffers() {
  const [offers, set] = useState<Map<string, Live>>(new Map());
  useEffect(() => {
    let live = true,
      busy = false,
      offset = 0,
      items: Offer[] = [],
      next = 0;
    function tick() {
      if (!live || document.hidden) return;
      const now = Date.now() + offset;
      if (items.length) {
        const active = items.filter((o) => Date.parse(o.end) > now);
        if (active.length !== items.length) next = 0;
        items = active;
        set(
          new Map(
            active.map((o) => [
              o.id,
              { ...o, seconds: Math.ceil((Date.parse(o.end) - now) / 1000) },
            ]),
          ),
        );
      }
      if (Date.now() >= next) void refresh();
    }
    async function refresh() {
      if (!live || busy || document.hidden) return;
      busy = true;
      try {
        const res = await fetch('/api/auth/offers', { cache: 'no-store' });
        if (!res.ok) throw Error();
        const data = await res.json();
        offset = Date.parse(data.now) - Date.now();
        items = data.items;
      } catch {
        items = [];
      } finally {
        busy = false;
        next = Date.now() + 15000;
        if (live) {
          if (!items.length) set(new Map());
          tick();
        }
      }
    }
    void refresh();
    const id = setInterval(tick, 1000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      live = false;
      clearInterval(id);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return offers;
}
export function DiscountBadge({ offer }: { offer?: Live }) {
  if (!offer) return null;
  const rate = ((offer.price - offer.amount) * 100) / offer.price;
  const percent =
    rate < 0.1 ? '<0,1' : (Math.floor(rate * 10) / 10).toLocaleString('vi-VN');
  return (
    <span
      className="discount29"
      title={offer.name}
      aria-label={'Giảm ' + percent + '%'}
    >
      {offer.kind === 'flash' && (
        <svg
          viewBox="0 0 24 24"
          width="15"
          height="15"
          fill="currentColor"
          aria-hidden
        >
          <path d="M14 1 3 14h7L8 23l13-14h-8z" />
        </svg>
      )}
      −{percent}%
    </span>
  );
}
export function SalePrice({
  offer: o,
  compact = false,
}: {
  offer: Live;
  compact?: boolean;
}) {
  const n = o.seconds,
    clock = [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
      .map((x) => String(x).padStart(2, '0'))
      .join(':');
  return (
    <div className="sale29" title={o.name}>
      {!compact && (
        <div>
          <span className="badge29">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden
            >
              <path d="M14 1 3 14h7L8 23l13-14h-8z" />
            </svg>
            {o.kind === 'flash' ? 'Flash Sale' : 'Khuyến mãi'}
          </span>
          <time aria-label={'Kết thúc sau ' + clock}>{clock}</time>
        </div>
      )}
      <div>
        <b>{money(o.amount)}</b>
        <del>{money(o.price)}</del>
      </div>
      <div className="stock29">
        <span className="left29">
          Còn {o.remaining.toLocaleString('vi-VN')} suất
        </span>
        {compact && (
          <time aria-label={'Kết thúc sau ' + clock}>
            <svg
              aria-hidden
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            {clock}
          </time>
        )}
      </div>
    </div>
  );
}
export function SaleShelf() {
  const offers = [...useOffers().values()].sort(
    (a, b) =>
      Number(b.kind === 'flash') - Number(a.kind === 'flash') ||
      Date.parse(a.end) - Date.parse(b.end),
  );
  if (!offers.length) return null;
  return (
    <section className="shelf29">
      <div className="head29">
        <h2>Ưu đãi đang diễn ra</h2>
        <a href="/courses">Tất cả khóa học →</a>
      </div>
      <div className="grid29">
        {offers.slice(0, 3).map((o) => (
          <a key={o.id} href={'/courses/' + encodeURIComponent(o.slug)}>
            <img alt="" src={'/home/' + (o.cover || 'office') + '.webp'} />
            <div>
              <h3>{o.title}</h3>
              <SalePrice offer={o} />
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}
