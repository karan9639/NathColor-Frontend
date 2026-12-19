import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts';
import { formatDate } from '@/utils/format';

const shades = ['#b5293b','#a96d30','#536b93','#76548c','#3a7665'];
const dayLabel=day=>formatDate(day).replace(/ \d{4}$/,'');

export default function ThroughputChart({data,stages}) {
  const peak=Math.max(1,...data.flatMap(row=>stages.map(([key])=>row[key])));
  return <div className="h-[clamp(12rem,24vw,17rem)] min-w-0 px-2 pb-2 pt-3" aria-hidden="true">
    <ResponsiveContainer width="100%" height="100%" debounce={60}>
      <BarChart data={data} margin={{left:0,right:8,top:6,bottom:0}} barMaxSize={24}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)"/>
        <XAxis dataKey="day" tickFormatter={dayLabel} tickLine={false} axisLine={false} fontSize={11} minTickGap={12}/>
        <YAxis width={32} domain={[0,peak]} tickCount={Math.min(peak+1,5)} allowDecimals={false} tickLine={false} axisLine={false} fontSize={11}/>
        <Tooltip labelFormatter={value=>formatDate(value)} cursor={{fill:'var(--color-muted)'}} contentStyle={{borderRadius:8,borderColor:'var(--color-border)'}}/>
        <Legend iconType="circle" iconSize={8} wrapperStyle={{fontSize:12}}/>
        {stages.map(([key,label],index)=><Bar key={key} dataKey={key} name={label} fill={shades[index]} radius={[3,3,0,0]} isAnimationActive={false}/>)}
      </BarChart>
    </ResponsiveContainer>
  </div>;
}
