import React, { useState, useMemo } from 'react';
import clsx from 'clsx';
import { Card } from './Card.jsx';
import { getSignal, SIGNAL_CLS } from '../utils/signals.js';
import { SECTOR_ORDER } from '../data/stocks.js';
import { exportWatchlistCSV } from '../utils/export.js';
import { CheckIcon, DownloadIcon } from '../components/Icons.jsx';

const SECTOR_FILTERS = ['ALL', ...SECTOR_ORDER];

function fmtP(p) {
  if (p == null) return '—';
  if (p >= 1000) return p.toLocaleString('en-ZA', { maximumFractionDigits: 0 });
  if (p >= 100)  return p.toFixed(1);
  return p.toFixed(2);
}

function getTimeframeChange(stock, tf) {
  if (tf === '5D')  return stock.changePct5D  ?? null;
  if (tf === '20D') return stock.changePct20D ?? null;
  return stock.changePct ?? null;
}

function MiniSparkline({ points, isUp }) {
  if (!points || points.length < 3) return <div style={{ width: 52, height: 18 }} />;
  const W = 52, H = 18;
  const min = Math.min(...points), max = Math.max(...points);
  const range = max - min || Math.abs(min) * 0.0005 || 1;
  const line = points.map((v, i) =>
    `${i === 0 ? 'M' : 'L'} ${((i / (points.length - 1)) * W).toFixed(1)},${(H - ((v - min) / range) * (H - 4) - 2).toFixed(1)}`
  ).join(' ');
  const baseY = (H - ((points[0] - min) / range) * (H - 4) - 2).toFixed(1);
  const positive = isUp ?? (points[points.length - 1] >= (points[0] || 0));
  const col = positive ? 'var(--color-bull)' : 'var(--color-bear)';
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true" style={{ display: 'block' }}>
      <line x1="0" y1={baseY} x2={W} y2={baseY} stroke="var(--color-tm)" strokeOpacity="0.3" strokeWidth="1" strokeDasharray="2 2" />
      <path d={line} stroke={col} strokeWidth="1.5" fill="none" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

const SENSITIVITY_CLS = {
  bull:    'bg-bull/10 text-bull border-bull/30',
  bear:    'bg-bear/10 text-bear border-bear/30',
  warn:    'bg-warn/10 text-warn border-warn/30',
  neutral: 'bg-bg-e text-ts border-bd',
};

const COLLAPSED_ROWS = 10;

const SORT_LABELS = {
  move: 'biggest move', changePct: 'return', sensitivity: 'sensitivity', price: 'price',
  name: 'name', display: 'ticker', sector: 'sector', signal: 'signal',
};

function sortValue(row, key) {
  if (key === 'move')        return row._chg == null ? -Infinity : Math.abs(row._chg);
  if (key === 'signal')      return getSignal(row._chg) ?? '';
  if (key === 'sensitivity') return row.sensitivity ?? '';
  if (key === 'changePct')   return row._chg ?? -Infinity;
  if (key === 'price')       return row.price ?? -Infinity;
  return row[key] ?? '';
}

function SortArrow({ active, dir }) {
  return <span className={clsx('ml-1 text-[8px]', active ? 'text-warn' : 'text-tx')}>{active ? (dir === 'asc' ? '▲' : '▼') : '·'}</span>;
}

export default function Watchlist({ stocks, timeframe = '1D', sparklines, onSelectStock }) {
  const [filter, setFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState({ key: 'move', dir: 'desc' });
  const [showAll, setShowAll] = useState(false);
  const [csvDone, setCsvDone] = useState(false);
  const [mobileDetail, setMobileDetail] = useState('sector');

  const liveCount = stocks.filter(s => s.isLive).length;
  const rows = useMemo(() => stocks.map(s => {
    const change = getTimeframeChange(s, timeframe);
    return { ...s, _chg: change };
  }), [stocks, timeframe]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = rows.filter(s => {
      if (filter !== 'ALL' && s.sector !== filter) return false;
      if (!q) return true;
      return (s.display || '').toLowerCase().includes(q)
        || (s.name || '').toLowerCase().includes(q)
        || (s.sector || '').toLowerCase().includes(q);
    });
    return [...base].sort((a, b) => {
      const av = sortValue(a, sort.key);
      const bv = sortValue(b, sort.key);
      const as = typeof av === 'string' ? av.toLowerCase() : av;
      const bs = typeof bv === 'string' ? bv.toLowerCase() : bv;
      if (as === bs) return 0;
      return sort.dir === 'asc' ? (as > bs ? 1 : -1) : (as < bs ? 1 : -1);
    });
  }, [rows, filter, query, sort]);

  // Long lists are collapsed to the biggest movers; sector/search filters show in full.
  const canCollapse = filter === 'ALL' && !query.trim() && filtered.length > COLLAPSED_ROWS;
  const visible = canCollapse && !showAll ? filtered.slice(0, COLLAPSED_ROWS) : filtered;

  function toggleSort(key) {
    setSort(p => p.key === key ? { key, dir: p.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' });
  }

  function handleCsv() {
    exportWatchlistCSV(filtered, timeframe);
    setCsvDone(true);
    setTimeout(() => setCsvDone(false), 2500);
  }

  const chgLabel = timeframe;

  return (
    <Card>
      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
        <div>
          <div className="font-serif text-[22px] text-tp leading-[1.1]">
            JSE <span className="italic text-warn">watchlist</span>
          </div>
          <div className="text-[12px] text-tm mt-1">
            {filtered.length} names · {liveCount} live · sorted by {SORT_LABELS[sort.key] ?? sort.key}{onSelectStock ? ' · click row to inspect' : ''}
          </div>
        </div>

        {/* Search + CSV */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-52">
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search ticker or name…"
              aria-label="Filter watchlist by ticker or company name"
              autoComplete="off"
              spellCheck={false}
              className="w-full min-h-11 sm:min-h-0 px-3 py-[6px] text-[12px] text-tp placeholder:text-tx bg-bg-e border border-bd rounded-lg focus:border-bd-x"
            />
          </div>
          <button type="button" onClick={handleCsv}
            className="min-h-11 sm:min-h-0 shrink-0 inline-flex items-center gap-1.5 px-3 py-[6px] text-[12px] text-ts border border-bd rounded-lg hover:text-tp hover:border-ts transition-colors cursor-pointer">
            {csvDone ? <><CheckIcon className="w-3 h-3" aria-hidden="true" />Saved</> : <><DownloadIcon className="w-3 h-3" aria-hidden="true" />CSV</>}
          </button>
        </div>
      </div>

      {/* Filter pills + mobile controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-[16px]">
        <div className="flex items-center gap-1.5 sm:flex-wrap pill-strip-mobile scrollbar-none">
          {SECTOR_FILTERS.map(f => (
            <button key={f} type="button" onClick={() => setFilter(f)}
              aria-pressed={f === filter}
              className={clsx(
                'shrink-0 min-h-11 sm:min-h-0 px-3 py-[5px] text-[12px] font-medium rounded-full cursor-pointer transition-colors snap-start',
                f === filter ? 'text-ink bg-paper' : 'text-ts hover:text-tp',
              )}
              style={f === filter ? { color: 'var(--color-ink)' } : {}}>
              {f === 'ALL' ? 'All' : f === 'Gold Miners' ? 'Gold' : f === 'Consumer Staples' ? 'Staples' : f}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 sm:hidden">
          <label className="sm:hidden flex items-center gap-2 min-h-11 px-3 text-[12px] text-ts border border-bd rounded-full">
            Detail
            <select
              value={mobileDetail}
              onChange={event => setMobileDetail(event.target.value)}
              className="bg-transparent text-tp outline-none"
              aria-label="Choose mobile watchlist detail"
            >
              <option value="sector">Sector</option>
              <option value="sensitivity">Sensitivity</option>
              <option value="signal">Signal</option>
              <option value="trend">Trend</option>
            </select>
          </label>
          <label className="sm:hidden flex items-center gap-2 min-h-11 px-3 text-[12px] text-ts border border-bd rounded-full">
            Sort
            <select
              value={sort.key}
              onChange={event => setSort({ key: event.target.value, dir: ['name', 'sensitivity', 'sector'].includes(event.target.value) ? 'asc' : 'desc' })}
              className="bg-transparent text-tp outline-none"
              aria-label="Sort mobile watchlist"
            >
              <option value="move">Biggest move</option>
              <option value="changePct">Return</option>
              <option value="sensitivity">Sensitivity</option>
              <option value="price">Price</option>
              <option value="name">Name</option>
              <option value="sector">Sector</option>
              <option value="signal">Signal</option>
            </select>
          </label>
        </div>
      </div>

      {/* Compact mobile rows */}
      <div className="sm:hidden divide-y divide-bd border-y border-bd">
        {visible.map(s => {
          const chg = s._chg;
          const isUp = (chg ?? 0) >= 0;
          const signal = getSignal(chg);
          const sigCls = SIGNAL_CLS[signal] ?? 'bg-bg-e text-ts border-bd';
          return (
            <div key={s.ticker} className="py-3 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1">
              <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-[12px] font-semibold text-tp">{s.display || s.ticker}</span>
                  <span className="truncate text-[12px] text-ts">{s.name}</span>
                </div>
                <div className="mt-1 text-[12px] text-tm min-h-[18px] flex items-center">
                  {mobileDetail === 'sector' && s.sector}
                  {mobileDetail === 'sensitivity' && (s.sensitivity
                    ? <span className={clsx('font-mono text-[10px] px-2 py-0.5 rounded-md border', SENSITIVITY_CLS[s.sensType] ?? SENSITIVITY_CLS.neutral)}>{s.sensitivity}</span>
                    : '—')}
                  {mobileDetail === 'signal' && (signal
                    ? <span className={clsx('font-mono text-[10px] px-2 py-0.5 rounded-full border', sigCls)}>{signal}</span>
                    : 'No signal')}
                  {mobileDetail === 'trend' && <MiniSparkline points={sparklines?.[s.ticker]?.points} />}
                </div>
              </div>
              <div className="text-right">
                <div className="font-mono text-[13px] font-semibold text-tp">{fmtP(s.price)}</div>
                <div className={clsx('mt-1 font-mono text-[12px] font-semibold', chg == null ? 'text-tm' : isUp ? 'text-bull' : 'text-bear')}>
                  {chg == null ? '—' : `${isUp ? '+' : ''}${chg.toFixed(2)}%`}
                </div>
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && (
          <div className="py-8 text-center text-[13px] text-tm">No stocks found for this filter</div>
        )}
      </div>

      {/* Desktop table */}
      <div className="hidden sm:block overflow-x-auto">
        <table className="w-full border-collapse">
          <caption className="sr-only">JSE watchlist prices, returns, sectors and market signals</caption>
          <thead>
            <tr className="border-b border-bd">
              {[
                { key: 'display',     label: 'Ticker',      align: 'left'  },
                { key: 'name',        label: 'Name',        align: 'left'  },
                { key: 'sensitivity', label: 'Sensitivity', align: 'left',  hideTablet: true },
                { key: 'price',       label: 'Price',       align: 'right' },
                { key: 'changePct',   label: chgLabel,      align: 'right' },
                { key: 'sector',      label: 'Sector',      align: 'right' },
                { key: 'signal',      label: 'Signal',      align: 'right', hideMobile: true },
                { key: 'spark',       label: 'Sparkline',   align: 'right', hideMobile: true },
              ].map(col => (
                <th key={col.key} scope="col"
                  aria-sort={sort.key === col.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  className={clsx(
                    'text-[11px] font-medium text-tm tracking-[0.05em] uppercase pb-2 align-middle',
                    col.key === 'price'
                      ? 'pl-1.5 pr-4'
                      : col.key === 'changePct'
                        ? 'pl-3 pr-4'
                        : col.key === 'sector'
                          ? 'pl-3 pr-2'
                          : 'px-1.5',
                    col.align === 'right' ? 'text-right' : 'text-left',
                    col.hideMobile && 'hidden sm:table-cell',
                    col.hideTablet && 'hidden md:table-cell',
                  )}>
                  {col.key === 'spark' ? (
                    <span className="inline-flex items-center justify-end py-1 leading-none uppercase tracking-[0.05em]">
                      {col.label}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleSort(col.key)}
                      className={clsx(
                        'min-h-11 sm:min-h-0 inline-flex items-center py-1 leading-none uppercase tracking-[0.05em] select-none hover:text-ts focus-visible:text-warn cursor-pointer',
                        col.align === 'right' && 'justify-end',
                      )}
                    >
                      {col.label}
                      <SortArrow active={sort.key === col.key} dir={sort.dir} />
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((s, i, arr) => {
              const chg = s._chg;
              const isUp = (chg ?? 0) >= 0;
              const signal = getSignal(chg);
              const sigCls = SIGNAL_CLS[signal] ?? 'bg-bg-e text-ts border-bd';
              return (
                <tr key={s.ticker}
                  onClick={() => onSelectStock?.(s)}
                  className={clsx(
                    'hover:bg-bg-h transition-colors',
                    onSelectStock && 'cursor-pointer',
                    i < arr.length - 1 && 'border-b border-bd',
                  )}>
                  <td className="py-3 px-1.5">
                    {onSelectStock ? (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onSelectStock(s); }}
                        className="font-mono text-[12px] font-semibold text-tp tracking-[0.04em] hover:text-warn cursor-pointer text-left"
                        aria-label={`Inspect ${s.name} (${s.display || s.ticker}) in Sector Drilldown`}
                      >
                        {s.display || s.ticker}
                      </button>
                    ) : (
                      <span className="font-mono text-[12px] font-semibold text-tp tracking-[0.04em]">{s.display || s.ticker}</span>
                    )}
                  </td>
                  <td className="py-3 px-1.5 text-[13.5px] text-tp">{s.name}</td>
                  <td className="py-3 px-1.5 text-left hidden md:table-cell">
                    {s.sensitivity ? (
                      <span className={clsx('font-mono text-[10.5px] px-2 py-0.5 rounded-md border whitespace-nowrap', SENSITIVITY_CLS[s.sensType] ?? SENSITIVITY_CLS.neutral)}>
                        {s.sensitivity}
                      </span>
                    ) : <span className="text-tm text-[12px]">—</span>}
                  </td>
                  <td className="py-3 pl-1.5 pr-4 text-right font-mono text-[13px] font-semibold text-tp num whitespace-nowrap">{fmtP(s.price)}</td>
                  <td className={clsx('py-3 pl-3 pr-4 text-right font-mono text-[13px] font-semibold num whitespace-nowrap', chg == null ? 'text-tm' : isUp ? 'text-bull' : 'text-bear')}>
                    {chg == null ? '—' : `${isUp ? '+' : ''}${chg.toFixed(2)}%`}
                  </td>
                  <td className="py-3 pl-3 pr-2 text-right text-[12px] text-ts whitespace-nowrap">{s.sector}</td>
                  <td className="py-3 px-1.5 text-right hidden sm:table-cell">
                    {signal
                      ? <span className={clsx('font-mono text-[10px] px-[7px] py-[2px] rounded-full border whitespace-nowrap', sigCls)}>{signal}</span>
                      : <span className="text-tm text-[12px]">—</span>}
                  </td>
                  <td className="py-3 px-1.5 text-right hidden sm:table-cell">
                    <div className="flex justify-end">
                      <MiniSparkline points={sparklines?.[s.ticker]?.points} isUp={chg != null ? isUp : undefined} />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="py-8 text-center text-[13px] text-tm">No stocks found for this filter</div>
        )}
      </div>

      {canCollapse && (
        <div className="mt-3 pt-3 border-t border-bd flex justify-center">
          <button
            type="button"
            onClick={() => setShowAll(v => !v)}
            aria-expanded={showAll}
            className="min-h-11 px-4 text-[12.5px] font-medium text-ts hover:text-tp border border-bd hover:border-ts rounded-full transition-colors cursor-pointer"
          >
            {showAll ? `Show top ${COLLAPSED_ROWS} movers only` : `Show all ${filtered.length} names`}
          </button>
        </div>
      )}
    </Card>
  );
}
