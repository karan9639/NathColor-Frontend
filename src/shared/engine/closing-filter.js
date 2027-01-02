// Shared between issued-day cards, the history API and all closing exports.
const U = value => String(value??"").trim().toUpperCase();
// The lots of a list are shared by all readers and never changed, so the text to search is made once for each.
const texts = new WeakMap();
export const textOf = (lot) => { let text = texts.get(lot); if (text === undefined) texts.set(lot, text = lotText(lot)); return text; };
const lotText = (lot) => U([lot.ref, lot.ids, (lot.oidList || []).join(" "), lot.manualLot, lot.manualCard, lot.entry?.lots, lot.openLots, lot.unverifiedLot, lot.checkedLot, (lot.jobCards || []).join(" "), lot.cust, (lot.custs || []).join(" "),
  lot.facts?.gsm, lot.facts?.uom, ...(lot.orderDetails || []).flatMap(o=>[o.oid,o.gsm,o.uom,o.brand,o.refPo]), lot.facts?.brand, lot.brand, lot.facts?.refPo, lot.refPo, lot.fabric, lot.fabricId, lot.colour, lot.mc, lot.loadedMachine, lot.entry?.actual_mc].filter(Boolean).join(" \n "));

export function lotFilter(f,states,closingState){
  const words=U(f.q).split(/\s+/).filter(Boolean);
  const matches=lot=> !states.size || states.has(closingState(lot)) || (states.has("lab") && lot.labdip==="NEEDED");
  const other=lot=>
    (!f.mc || [lot.mc,lot.entry?.actual_mc || lot.loadedMachine].some(mc=>U(mc)===U(f.mc))) &&
    (!f.cust || (lot.custs?.length?lot.custs:[lot.cust]).some(c=>U(c)===U(f.cust))) &&
    (!f.brand || (lot.orderDetails?.length?lot.orderDetails:[lot.facts||lot]).some(o=>U(o.brand||"Not available")===U(f.brand))) &&
    words.every(word=>textOf(lot).includes(word));
  return {other,matches,all:lot=>other(lot)&&matches(lot)};
}
