import { useState } from 'react';
import { formatNumber } from '@/utils/format';
import { Field, Input, Select } from '@/components/ui/field';
import { PageHeader, Panel, PanelHeader } from '@/components/ui/panel';
export default function GsmPage() {
    const [mode, setMode] = useState('kg-to-m');
    const [gsm, setGsm] = useState('180');
    const [width, setWidth] = useState('60');
    const [widthUnit, setWidthUnit] = useState('in');
    const [quantities, setQuantities] = useState({'kg-to-m':'100','m-to-kg':'100',gsm:'100'});
    const qty=quantities[mode];
    const widthM = Number(width) * (widthUnit === 'in' ? 0.0254 : 0.01);
    const g = Number(gsm);
    const q = Number(qty);
    const widthError=width && !(widthM>0) ? 'Enter a width above zero.' : '';
    const gsmError=gsm && !(g>0) ? 'Enter a GSM above zero.' : '';
    const quantityError=qty && q<0 ? 'Enter zero or a positive quantity.' : '';
    const valid=Number.isFinite(widthM)&&widthM>0&&qty!==''&&Number.isFinite(q)&&q>=0
      && (mode==='gsm'||Number.isFinite(g)&&g>0);
    const gramsPerMetre = g * widthM;
    let result = 0;
    let label = '';
    if (mode === 'kg-to-m') {
        result = gramsPerMetre ? (q * 1000) / gramsPerMetre : 0;
        label = 'metres';
    }
    else if (mode === 'm-to-kg') {
        result = (q * gramsPerMetre) / 1000;
        label = 'kg';
    }
    else {
        result = widthM ? q / widthM : 0;
        label = 'GSM';
    }
    return (<>
      <PageHeader title="GSM Calculator" description="Convert between kilograms, metres and GSM for a given fabric width."/>
      <div className="grid w-full max-w-5xl gap-5 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Inputs"/>
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <Field label="Calculation" htmlFor="mode" className="sm:col-span-2">
              <Select id="mode" value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="kg-to-m">Kilograms to metres</option>
                <option value="m-to-kg">Metres to kilograms</option>
                <option value="gsm">Grams per running metre to GSM</option>
              </Select>
            </Field>
            {mode !== 'gsm' && (<Field label="GSM (g/m²)" htmlFor="gsm" error={gsmError}>
                <Input id="gsm" type="number" step="any" inputMode="decimal" value={gsm} onChange={(e) => setGsm(e.target.value)}/>
              </Field>)}
            <Field label="Width" htmlFor="width" error={widthError} className="sm:col-span-2">
              <div className="flex gap-2">
                <Input id="width" type="number" step="any" inputMode="decimal" value={width} onChange={(e) => setWidth(e.target.value)}/>
                <Select aria-label="Width unit" value={widthUnit} onChange={(e) => {
                  const unit=e.target.value;
                  if (width!=='' && Number.isFinite(widthM)) setWidth(String(Number((widthM/(unit==='in'?0.0254:0.01)).toFixed(6))));
                  setWidthUnit(unit);
                }} className="w-28 shrink-0">
                  <option value="in">inch</option>
                  <option value="cm">cm</option>
                </Select>
              </div>
            </Field>
            <Field label={mode === 'kg-to-m' ? 'Kilograms' : mode === 'm-to-kg' ? 'Metres' : 'Grams per running metre'} htmlFor="qty" error={quantityError} className={mode === 'gsm' ? '' : 'sm:col-span-2'}>
              <Input id="qty" type="number" step="any" inputMode="decimal" value={qty} onChange={(e) => setQuantities({...quantities,[mode]:e.target.value})}/>
            </Field>
          </div>
        </Panel>
        <Panel className="flex flex-col justify-center bg-primary-soft">
          <div className="p-6 text-center" aria-live="polite">
            <p className="text-sm font-medium text-muted-foreground">Result</p>
            <p className="tabular mt-2 break-all text-3xl font-semibold sm:text-5xl text-primary">{valid?formatNumber(result):'—'}</p>
            <p className="mt-1 text-lg">{valid?label:'Enter valid measurements'}</p>
            {valid && mode !== 'gsm' && <p className="tabular mt-4 text-xs text-muted-foreground">{formatNumber(gramsPerMetre)} g per running metre</p>}
          </div>
        </Panel>
      </div>
    </>);
}
