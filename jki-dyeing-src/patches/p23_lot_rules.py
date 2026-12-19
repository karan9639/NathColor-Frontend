# p23: rule explanations on the lots - the lot panel says which rules shaped the lot and how
# ("Rules: 1: max 100 kg in one batch; 3: only on machines J-10, J-11"); a machine-plan card carries RULE n.
from pathlib import Path
import sys
p = Path(sys.argv[1]); s = p.read_text(encoding='utf-8')
def rep(a, b):
    global s
    if s.count(a) != 1: raise RuntimeError('p23: anchor not found once: ' + a[:80])
    s = s.replace(a, b)
rep('''                      r.tag &&
                        i(
                          "div",
                          { class: "small ink2", children: r.tag },''', '''                      r.ruleTxt &&
                        i("div", { class: "small rule-lot", children: [i("b", { children: "Rules: " }), r.ruleTxt] }),
                      r.tag &&
                        i(
                          "div",
                          { class: "small ink2", children: r.tag },''')
rep('''          !p.lk &&
            p.tag &&
            p.tag.startsWith("PRE-PLAN") &&''', '''          p.rules && p.rules.length > 0 &&
            i("div", { class: "tagline rule-tag", title: "Rules: " + p.ruleTxt, children: "RULE " + p.rules.join(", ") }),
          !p.lk &&
            p.tag &&
            p.tag.startsWith("PRE-PLAN") &&''')
p.write_text(s, encoding='utf-8')
