"""Presentation-only NathColor embedded layout. Keep role navigation and APIs intact."""
import sys
from pathlib import Path
p = Path(sys.argv[1]); s = p.read_text(encoding="utf-8")
def rep(old, new):
    assert s.count(old) == 1, (s.count(old), old[:120])
    return s.replace(old,new)
# Embedded layout is explicit and only used in a frame. Standalone and TV keep their original layout.
s = rep('function Ar(p) {', '''const nathEmbedded = window.self !== window.top && new URLSearchParams(location.search).get("embedded") === "1";
if (nathEmbedded) document.documentElement.classList.add("nath-embedded");
function Ar(p) {
  if (nathEmbedded) p = "light";''')
# role-aware native navigation; same role map, same existing hash routes
anchor = '''                        i(
                          "div",
                          {
                            class: "grow",
                            style: { minWidth: 0 },
                            children: [
                              i("div", { class: "eyebrow ellipsis", children: Jgroup(b, J) }),'''
s = rep(anchor, '''                        nathEmbedded && i("select", {
                          class: "input nath-route-picker",
                          "aria-label": "Planner section",
                          value: J,
                          onChange: (A) => ci("/" + A.target.value),
                          children: [
                            J === "search" && i("option", { value: "search", children: "Search results" }),
                            ...(Ir[b] || []).map(([A,Y]) => i("optgroup", {
                              label: A,
                              children: Y.map(W => i("option", { value: W, children: y(W) }, W))
                            }, A))
                          ]
                        }),
''' + anchor)
# preserve search result, role fallback and normal links. Don't display success for zero imported orders.
s = rep('let m = d.P && d.J && Math.floor(d.P.imported_at) === ii();', '''let m = d.P && d.J && Math.floor(d.P.imported_at) === ii();
  if (o.nath?.ordersFrom === "upload") {
    const ready=o.nath.readiness||{};
    m=Boolean(ready.productionReady);
  } else if (o.nath && o.nath.ordersFrom !== "upload") {
    const counts = o.nath.orders?.counts;
    m = Boolean(m && counts && Number(counts.lines) > 0 && !(o.nath.orders?.warnings || []).length);
  }''')
# Preserve original sign-in behavior but return to the host when embedded.
s = rep('encodeURIComponent(location.pathname + location.search + location.hash);', 'encodeURIComponent(nathEmbedded ? "/planning/jki-dyeing" : location.pathname + location.search + location.hash);')
p.write_text(s, encoding="utf-8", newline="\n")
