import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatDate, formatNumber } from '@/utils/format';
import { TREND } from './trend-series';

const short = date => formatDate(date).replace(/\/\d{4}$/, '');

export default function TrendChart({ rows, unit, measure }) {
  return <div className="h-[clamp(13rem,26vw,18rem)] min-w-0 px-2 pt-3" aria-hidden="true">
    <ResponsiveContainer width="100%" height="100%" debounce={60}>
      <LineChart data={rows} margin={{ left: 4, right: 12, top: 6, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--color-border)"/>
        <XAxis dataKey="date" tickFormatter={short} tickLine={false} axisLine={false} fontSize={11} minTickGap={18}/>
        <YAxis width={52} tickFormatter={value => formatNumber(value)} tickLine={false} axisLine={false} fontSize={11} allowDecimals={false}/>
        <Tooltip labelFormatter={date => (unit === 'day' ? '' : unit === 'week' ? 'Week from ' : 'Month from ') + formatDate(date)} formatter={value => formatNumber(value) + (measure === 'Kg' ? ' KG' : ' lots')} contentStyle={{ borderRadius: 8, borderColor: 'var(--color-border)' }}/>
        <Legend itemSorter={null} iconType="plainline" iconSize={14} wrapperStyle={{ fontSize: 12 }} formatter={name => <span style={{ color: 'var(--color-foreground)' }}>{name}</span>}/>
        {TREND.map(([key, label, colour]) => <Line key={key} type="linear" dataKey={key + measure} name={label} stroke={colour} strokeWidth={2} dot={rows.length < 3} activeDot={{ r: 4 }} isAnimationActive={false}/>)}
      </LineChart>
    </ResponsiveContainer>
  </div>;
}
