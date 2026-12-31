import { useState } from 'react';
import { useWorkspaceQuery } from '../hooks/use-workspace-query.js';
import { plannerHref } from './navigation.js';
import { calendarView } from './calendar-view.js';

const missing = 'Not available';
const num = (value, digits = 0) => Number.isFinite(value) ? value.toLocaleString('en-IN', { maximumFractionDigits: digits }) : missing;
const pct = value => Number.isFinite(value) ? Math.round(value * 100) + '%' : '—';
const shades = ['White', 'Light', 'Medium', 'Dark', 'Black'];
const reasons = {
  BELOW_MIN_LOAD: 'Too small for the free machines. Only these machines can take them at the minimum load:',
  MACHINES_FULL: 'Waiting behind earlier or higher-priority lots on:',
  RULE_DAILY_LIMIT: 'A planning rule limits these lots per day on:',
  FIXED_DATE: 'Fixed DYE ON date on:', FIXED_DATE_FULL: 'The fixed DYE ON date had no free slot. Moved to:',
};

function Fact({ label, value, detail }) {
  return <div className="plan-fact"><div className="small muted">{label}</div><strong>{value}</strong>{detail && <div className="tiny muted">{detail}</div>}</div>;
}

// Looking at another range only reads the saved plan. It never plans again.
export function PlanCalendar({ useRead, formatDate }) {
  const [params, update] = useWorkspaceQuery(), from = params.get('from') || '', to = params.get('to') || '', days = ['7', '30', 'all'].includes(params.get('days')) ? params.get('days') : '14';
  const custom = !!(from && to), [draft, setDraft] = useState({ from, to }), [picking, setPicking] = useState(custom);
  const { data, error, loading, refreshing, reload } = useRead('/api/plan/calendar?' + (custom ? new URLSearchParams({ from, to }) : 'days=' + days));
  const choose = value => {
    if (value === 'custom') { setPicking(true); return; }
    setPicking(false); setDraft({ from: '', to: '' }); update({ days: value === '14' ? null : value, from: null, to: null });
  };
  if (error && !data) return <div className="card pad col gap8" role="alert"><strong>The calendar could not be loaded.</strong><span>{error}</span><div className="row wrap gap8"><button type="button" className="btn outline" onClick={reload}>Try again</button>{custom && <button type="button" className="btn outline" onClick={() => choose('14')}>Show 14 working days</button>}</div></div>;
  if (loading || !data) return <p role="status" className="card pad">Loading calendar…</p>;
  const plan = calendarView(data);
  if (!plan) return <section className="card pad col gap8"><h2>No saved plan</h2><p className="small muted">Generate a plan in Plan status to see the calendar.</p></section>;
  const { totals, range, waiting, dates, heat } = plan, limit = { min: formatDate(plan.from, 'iso') || undefined, max: formatDate(plan.to, 'iso') || undefined };
  return <div className="col gap16 plan-calendar">
    <div className="toolbar">
      <div className="grow"><p className="small muted">Planned dyeing dates{plan.from && plan.to ? `. ${formatDate(plan.from, 'ddd dd-mmm-yyyy')} to ${formatDate(plan.to, 'ddd dd-mmm-yyyy')}` : ''}{refreshing && ' · Refreshing…'}</p></div>
      <label className="row gap8 small">Show <select className="input" aria-label="Plan horizon" value={picking || custom ? 'custom' : days} onChange={event => choose(event.target.value)}>
        <option value="7">7 working days</option><option value="14">14 working days</option><option value="30">30 working days</option><option value="all">Whole plan{plan.available ? ` (${plural(plan.available)})` : ''}</option><option value="custom">Date range</option></select></label>
      {picking && <form className="row wrap gap8" onSubmit={event => { event.preventDefault(); update({ from: draft.from, to: draft.to, days: null }); }}>
        <input className="input" type="date" aria-label="From date" required {...limit} value={draft.from} onChange={event => setDraft(old => ({ ...old, from: event.target.value }))}/>
        <input className="input" type="date" aria-label="To date" required min={draft.from || limit.min} max={limit.max} value={draft.to} onChange={event => setDraft(old => ({ ...old, to: event.target.value }))}/>
        <button className="btn primary sm" disabled={!draft.from || !draft.to}>Show</button></form>}
    </div>
    {(data.draftOnly || data.stale) && <div className="clean-alert" role="status"><span>{data.draftOnly ? 'Draft from saved planning data. Dates may change before issue.' : 'The plan is being updated with newer data. The last valid plan is shown.'}</span><a className="btn outline small" href={plannerHref('nath')}>Planner overview</a></div>}
    {error && <div className="clean-alert" role="alert"><span>{error} The calendar below may be out of date.</span><button type="button" className="btn outline small" onClick={reload}>Try again</button></div>}
    <section className="card pad plan-facts" aria-label="Whole plan">
      <Fact label="Lots in the plan" value={num(totals.lots)} detail={totals.lots !== null && `${num(totals.scheduled)} scheduled · ${num(totals.unscheduled)} without a slot`}/>
      <Fact label="Scheduled KG" value={num(totals.scheduledKg)} detail={totals.unscheduled === null ? null : totals.unscheduled ? num(totals.unscheduledKg) + ' KG without a slot' : 'All KG scheduled'}/>
      <Fact label="Last planned day" value={totals.horizonEnd ? formatDate(totals.horizonEnd, 'ddd dd-mmm-yyyy') : totals.horizonEnd === 0 ? '—' : missing} detail={totals.horizonDays !== null && `${num(totals.horizonDays)} working days${plan.workDays !== null ? ` · ${num(plan.workDays, 1)} if every slot could be used` : ''}`}/>
      <Fact label={`Slots used, ${plural(plan.days.length)}`} value={range.lots === null || range.cap === null ? missing : `${num(range.lots)} / ${num(range.cap)}`} detail={range.lots !== null && range.cap !== null && `${pct(range.cap ? range.lots / range.cap : NaN)} used · ${num(range.free)} free${range.slots !== range.cap ? ` · ${num(range.slots)} machine slots` : ''}`}/>
      <Fact label={`KG, ${plural(plan.days.length)}`} value={num(range.kg)} detail={range.kg !== null && range.kgCap !== null && `${pct(range.kgCap ? range.kg / range.kgCap : NaN)} of ${num(range.kgCap)} KG machine capacity`}/>
      <Fact label="Small lots in view" value={num(range.small)} detail={[totals.minLoad !== null && (totals.minLoad > 0 ? `Below ${pct(totals.minLoad)} machine load` : 'No minimum machine load set'), range.ded !== null && `${num(range.ded)} on BLACK / WHITE machines`].filter(Boolean).join(' · ')}/>
    </section>
    {!plan.days.length ? <section className="card pad"><strong>No working days in this range.</strong></section> : <section className="card">
      <div className="tablewrap"><table className="t"><thead><tr>{['Day', 'Slots used', 'Lots', 'Free', 'KG', 'KG load', 'Small lots', 'Shades on general machines', 'Free machines'].map((name, n) => <th scope="col" key={name} className={n > 1 && n < 7 ? 'n' : ''}>{name}</th>)}</tr></thead>
        <tbody>{dates.map(day => day.open ? <tr key={day.date}>
          <td className="nowrap"><a className="linkbtn bold" href={plannerHref('machine/' + day.day)} aria-label={'Open Machine Plan for ' + formatDate(day.date, 'ddd dd-mmm-yyyy')}>{formatDate(day.date, 'ddd dd-mmm')}</a> <span className="muted small">day {day.day}</span>{plan.approved.includes(day.date) && <div className="tiny muted">Approved working day</div>}</td>
          <td style={{ minWidth: '120px' }}><div className="plan-meter" role="img" aria-label={pct(day.util) + ' of slots used'}><span style={{ width: Math.min(100, day.util * 100) + '%' }}/></div></td>
          <td className="n">{day.lots} / {day.cap}{day.cap !== day.slots && <div className="tiny muted">{day.slots} slots</div>}</td><td className="n">{day.free || ''}</td><td className="n">{num(day.kg)}</td><td className="n">{pct(day.kgUtil)}</td><td className="n">{day.small || ''}</td>
          <td><div className="row wrap gap4">{day.mix.map((n, k) => n ? <span key={k} className={`shade s${k + 1}`} title={shades[k]}>{shades[k][0]} {n}</span> : null)}{day.ded ? <span className="badge info">BLACK / WHITE M/C {day.ded}</span> : null}</div></td>
          <td className="small">{day.freeMc ? day.freeMc.map(m => m.mc + (m.n > 1 ? ' ×' + m.n : '')).join(', ') || (day.free ? '' : 'None') : missing}{day.down.length > 0 && <div className="muted">Down: {day.down.join(', ')}</div>}</td>
        </tr> : <tr key={day.date} className="plan-off"><td className="nowrap">{formatDate(day.date, 'ddd dd-mmm')}</td><td colSpan={8} className="muted">{day.why}</td></tr>)}</tbody></table></div>
    </section>}
    {(!waiting || waiting.length > 0 || totals.unscheduled > 0) && <section className="card pad col gap8"><h3>Why later lots are waiting</h3>
      <div className="tablewrap"><table className="t"><thead><tr><th scope="col">Reason</th><th scope="col" className="n">Lots</th><th scope="col" className="n">KG</th><th scope="col">Last day</th></tr></thead>
        <tbody>{totals.unscheduled > 0 && <tr><td>No suitable slot in the plan. <a className="linkbtn" href={plannerHref('machine?review=opening')}>See each lot</a></td><td className="n">{num(totals.unscheduled)}</td><td className="n">{num(totals.unscheduledKg)}</td><td>—</td></tr>}
          {!waiting && <tr><td colSpan={4} className="muted">This plan was saved before waiting reasons were recorded. They are added the next time the plan is updated.</td></tr>}
          {(waiting || []).map(row => <tr key={row.code + row.mc}><td>{reasons[row.code] || row.code} <b>{row.mc}</b></td><td className="n">{num(row.lots)}</td><td className="n">{num(row.kg)}</td><td className="nowrap">{formatDate(row.last, 'ddd dd-mmm')}</td></tr>)}</tbody></table></div>
      <p className="small muted">Free slots are planned slots, not live machine status. Check the machine on the Live Board before starting work.</p></section>}
    {plan.days.length > 0 && <section className="card"><div className="hd"><h3>Lots per customer per day</h3></div><div className="bd"><div className="tablewrap max"><table className="t heat"><thead><tr><th scope="col">Customer</th>{plan.days.map(day => <th scope="col" key={day.date} className="center">{formatDate(day.date, 'dd-mmm')}</th>)}<th scope="col" className="n">Total</th></tr></thead>
      <tbody>{plan.customers.map(row => <tr key={row.cust}><td className="ellipsis bold" style={{ maxWidth: '280px' }} title={row.cust}>{row.cust}</td>{plan.days.map((day, k) => [day, row.days[k]]).map(([day, n]) => <td key={day.date} className="hc" style={n ? { background: `color-mix(in srgb, var(--accent) ${12 + Math.round(n / heat * 68)}%, white)`, color: n / heat > 0.6 ? '#fff' : undefined } : undefined}>{n || ''}</td>)}<td className="n bold">{row.tot}</td></tr>)}</tbody></table></div></div></section>}
  </div>;
}
const plural = n => `${n} day${n === 1 ? '' : 's'}`;
