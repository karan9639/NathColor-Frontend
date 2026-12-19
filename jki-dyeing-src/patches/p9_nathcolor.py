# UI 1.5.2 inside NathColor - part 9 (the same app; only what NathColor changes)
#  - sign-in: the NathColor account (no names + PINs); sign out = out of NathColor too; a link back to NathColor
#  - Today step 1: the orders, job cards and greige stock come from NathColor (button 'Take from NathColor'; RUN PLAN takes them too)
#  - a 'NathColor data' page: what was taken, when NathColor last got each report, warnings, the kg rules, a check against an ERP
#    pendency file, options (orders / greige stock from NathColor or from Excel files)
#  - Greige stock: from NathColor U-2 + U-3 (the planner takes a new stock by itself)
#  - People: NathColor accounts with their planner role; Data: MongoDB, a copy to download, the planner computer's data taken over
#  - Settings: kg extra % for laminated fabric / fabric only (calculated kg when there is no ERP kg)
# Every change is behind window.__NATH (set from /api/session) - the standalone app is not changed by it.
import sys
p = sys.argv[1]
with open(p, encoding="utf-8") as source:
    s = source.read()


def rep(old, new, cnt=1):
    global s
    assert s.count(old) == cnt, (s.count(old), old[:120])
    s = s.replace(old, new)


def call_span(src, idx):
    """start/end of the jsx call i( ... ) that contains position idx (the nearest i( before idx)."""
    st = src.rfind("i(", 0, idx)
    assert st >= 0
    j = st + 1
    depth = 0
    n = len(src)
    while j < n:
        ch = src[j]
        if ch in "\"'":
            q = ch; j += 1
            while src[j] != q:
                j += 2 if src[j] == "\\" else 1
            j += 1; continue
        if ch == "`":
            j += 1
            while True:
                c2 = src[j]
                if c2 == "\\": j += 2; continue
                if c2 == "`": j += 1; break
                if c2 == "$" and src[j + 1] == "{":
                    d2 = 1; j += 2
                    while d2:
                        if src[j] == "{": d2 += 1
                        elif src[j] == "}": d2 -= 1
                        elif src[j] in "\"'":
                            q = src[j]; j += 1
                            while src[j] != q:
                                j += 2 if src[j] == "\\" else 1
                        j += 1
                    continue
                j += 1
            continue
        if ch in "([{":
            depth += 1
        elif ch in ")]}":
            depth -= 1
            if depth == 0:
                return st, j + 1
        j += 1
    raise AssertionError("no end")


def containing(idx, start=None):
    """the innermost jsx call i( ... ) that holds position idx"""
    k = idx if start is None else start
    while True:
        st = s.rfind("i(", 0, k)
        assert st >= 0, "no call"
        a, b = call_span(s, st + 2)
        if a <= idx < b and a == st:
            return a, b
        k = st


def outer_call(anchor, levels=1):
    """the jsx call that holds the anchor text, `levels` calls out"""
    idx = s.index(anchor)
    a, b = containing(idx)
    for _ in range(levels - 1):
        a, b = containing(idx, a)
    return a, b


# ---------------------------------------------------------------- messages: NathColor, not 'the planner computer'
rep('''        "Cannot reach the planner computer - is it on and is the planner running?",''',
    '''        window.__NATH ? "Cannot reach NathColor - check the internet connection and try again." : "Cannot reach the planner computer - is it on and is the planner running?",''')
rep('''      error: "Upload failed - is the planner computer reachable?",''',
    '''      error: window.__NATH ? "Upload failed - cannot reach NathColor." : "Upload failed - is the planner computer reachable?",''')

# ---------------------------------------------------------------- sign-in / sign-out
rep('''      let v = await L("/api/session");
      if (v.ok === !1 && v.offline) r(v.error);
      else a(v);''', '''      let v = await L("/api/session");
      if (v && v.nath) nathMode(v.nath);
      if (v.ok === !1 && v.offline) r(v.error);
      else a(v);''')
rep('''  if (p.setup)
    return i(Ba, { onDone: n, app: p.app }, void 0, !1, void 0, this);''', '''  if (p.nath && !p.user) return i(NathLogin, { nath: p.nath });
  if (p.setup)
    return i(Ba, { onDone: n, app: p.app }, void 0, !1, void 0, this);''')
rep('''        await L("/api/logout", {}), n();''', '''        let lo = await L("/api/logout", {});
        if (lo && lo.nath) return nathSignedOut(lo.login);
        n();''')
# a link back to NathColor under the 'Live' line of the side bar (not when the planner is inside NathColor's own page)
a, b = outer_call(': "Reconnecting...",')
s = s[:b] + ''',
                        window.__NATH && window.top === window &&
                          i("a", { class: "tiny nath-back", href: window.__NATH.home || "/", children: "\\u2190 Back to NathColor" })''' + s[b:]

# ---------------------------------------------------------------- Today: step 1 from NathColor
rep('''{ class: "ttl", children: "Import ERP files" },''', '''{ class: "ttl", children: o.nath && o.nath.ordersFrom !== "upload" ? "Orders from NathColor" : "Import ERP files" },''')
a, b = outer_call('label: "Today\'s 2 ERP files (+ greige stock report)",')
s = s[:a] + 'o.nath && o.nath.ordersFrom !== "upload" ? i(NathStep, { home: o, user: p, busy: v, setBusy: c, reload: n, toast: a }) : ' + s[a:]
rep('''  for (let b of o.imports.warnings || []) g.push(["warn", b, null]);''', '''  for (let b of o.imports.warnings || []) g.push(["warn", b, null]);
  if (o.nath && o.nath.ordersFrom !== "upload") {
    for (let b of (o.nath.orders && o.nath.orders.warnings) || []) g.push(["warn", b, "#/nath"]);
    if (o.nath.newer && o.nath.newer.length && p.role === "planner")
      g.push(["info", `NathColor has newer data (${o.nath.newer.join(", ")}) - Re-plan takes it`, "#/nath"]);
  }''')
rep('''                            children: "No plan yet - import the files first.",''', '''                            children: o.nath && o.nath.ordersFrom !== "upload" ? "No plan yet - Re-plan takes the orders from NathColor and plans." : "No plan yet - import the files first.",''')
rep('''                              disabled: !!v || !d.P,
                              children: "Re-plan",''', '''                              disabled: !!v || (!d.P && !(o.nath && o.nath.ordersFrom !== "upload")),
                              children: "Re-plan",''')
rep('''        children: "Import the ERP files on Today first.",''', '''        children: window.__NATH ? "Re-plan on Today first (it takes the orders from NathColor)." : "Import the ERP files on Today first.",''')

rep('''  else if (Math.floor(o.greigeReport.imported_at) < ii())
    g.push([
      "warn",
      `Greige stock report is from ${I(o.greigeReport.imported_at, "ddd dd-mmm")} - import today's`,
      "#/greige/stock",
    ]);''', '''  else if (o.nath && o.nath.greigeFrom !== "upload") {
    let g2 = (o.nath.imports || []).find((e) => e.module === "u2-stock") || {},
      g3 = (o.nath.imports || []).find((e) => e.module === "u3-stock") || {};
    if ((g2.day && g2.day < ii()) || (g3.day && g3.day < ii()))
      g.push(["warn", `Greige stock in NathColor: U-2 of ${g2.day ? I(g2.day, "ddd dd-mmm") : "-"}, U-3 of ${g3.day ? I(g3.day, "ddd dd-mmm") : "-"} - import today's stock in NathColor`, "#/stock"]);
  } else if (Math.floor(o.greigeReport.imported_at) < ii())
    g.push([
      "warn",
      `Greige stock report is from ${I(o.greigeReport.imported_at, "ddd dd-mmm")} - import today's`,
      "#/greige/stock",
    ]);''')

rep('''                      "Not today's report - import the latest one so the stock flags are right.",''',
    '''                      window.__NATH ? "Not today's stock - import today's greige stock in NathColor (ERP Imports > Greige Stock U-2 / U-3)." : "Not today's report - import the latest one so the stock flags are right.",''')

# ---------------------------------------------------------------- an order line: where its kg comes from
rep('''                      p.pendQty
                        ? `${P(p.pendQty, 2)} ${p.uom} (${R(p.pendKg)} kg)`
                        : "",
                    ],''', '''                      p.pendQty
                        ? `${P(p.pendQty, 2)} ${p.uom} (${R(p.pendKg)} kg)`
                        : "",
                    ],
                    ["Kg from", p.kgSrc ? p.kgSrc + (p.product ? " - " + p.product : "") : ""],''')

# ---------------------------------------------------------------- Greige stock: from NathColor
rep('''        g && i(Ii, { label: "New greige stock report (.xlsx)", multiple: !1, onFiles: m, busy: f }),''',
    '''        g && (window.__NATH ? i(NathStock, { user: p, reload: r, upload: i(Ii, { label: "New greige stock report (.xlsx)", multiple: !1, onFiles: m, busy: f }) })
          : i(Ii, { label: "New greige stock report (.xlsx)", multiple: !1, onFiles: m, busy: f })),''')

# the greige store's stock report tab (Lot making > Stock report & names): from NathColor too
a, b = outer_call('label: "ERP greige stock report (.xlsx)",')
up = s[a:b]
s = s[:a] + '(window.__NATH ? i(NathStock, { user: p, upload: ' + up + ' }) : ' + up + ')' + s[b:]

# ---------------------------------------------------------------- Settings: kg extra of a calculated kg
a, b = outer_call('label: "Extra allowance %",')
s = s[:b] + ''',
                    i(N, {
                      label: "Kg extra - laminated fabric %",
                      hint: "No ERP kg for the order: calculated kg (metres x width x GSM) of a laminated fabric order + this %",
                      children: i("input", { class: "input", inputMode: "decimal", disabled: h, value: n.kgExtraLam ?? 18,
                        onInput: (w) => l("kgExtraLam", b(w.target.value)) }),
                    }),
                    i(N, {
                      label: "Kg extra - fabric only %",
                      hint: "No ERP kg for the order: calculated kg of a fabric (not laminated) order + this %",
                      children: i("input", { class: "input", inputMode: "decimal", disabled: h, value: n.kgExtraFab ?? 5,
                        onInput: (w) => l("kgExtraFab", b(w.target.value)) }),
                    })''' + s[b:]

# ---------------------------------------------------------------- Data & backup: NathColor
rep('''  let l = r.lan || [],''', '''  let l = window.__NATH ? [location.origin + "/jki-dyeing/index.html"] : r.lan || [],''')
rep('''{ children: "Open on phones, tablets and other computers" },''', '''{ children: window.__NATH ? "Open on phones, tablets and TVs" : "Open on phones, tablets and other computers" },''')
a, b = outer_call('"1. Connect the phone / tablet to the ",', 1)
s = s[:a] + 'window.__NATH ? i("div", { children: "1. Any phone, tablet or TV browser with internet (mobile data or Wi-Fi)." }) : ' + s[a:]
rep('''"3. Sign in with your name and PIN. Tip: ",''', '''window.__NATH ? "3. Sign in with the NathColor account once (the planner keeps it 30 days). Tip: " : "3. Sign in with your name and PIN. Tip: ",''')
rep('''"This computer must stay on with the planner window open. If it asks to allow incoming connections, click Allow.",''',
    '''window.__NATH ? "The TV: open the address with #/live?tv=1 at the end - the live board, full screen." : "This computer must stay on with the planner window open. If it asks to allow incoming connections, click Allow.",''')
rep('''"A copy of all data is made every day by itself (kept 30 days) in the data folder:",''',
    '''window.__NATH ? "The planner's data is kept in NathColor's database (MongoDB) and saved after every change:" : "A copy of all data is made every day by itself (kept 30 days) in the data folder:",''')
rep('''"To move the planner to another computer: copy the whole planner folder (with its data folder) and start it there.",''',
    '''window.__NATH ? "The download is a planner data file (as planner.db of the planner computer)." : "To move the planner to another computer: copy the whole planner folder (with its data folder) and start it there.",''')
a, b = outer_call('children: "Make a backup now",')
s = s[:a] + '!window.__NATH && ' + s[a:]
# the planner computer's data -> NathColor (one time): a card before 'Move from the Excel planner'
lv = 1
while True:
    a, b = outer_call('"Move from the Excel planner (one time)",', lv)
    if s[a:a + 160].replace(" ", "").replace("\n", "").startswith('i("div",{class:"card"'):
        break
    lv += 1
    assert lv < 9
g0 = s.rfind('p.role === "planner" &&', 0, a)
assert s[g0:a].replace(" ", "").replace("\n", "") == 'p.role==="planner"&&', s[g0:a]
s = s[:g0] + 'window.__NATH && p.role === "planner" && i(NathRestore, { user: p }),\n        ' + s[g0:]

# ---------------------------------------------------------------- the pages
rep('''    users: { t: "People & PINs", i: "users", c: Wr },''', '''    users: { t: "People & PINs", i: "users", c: WrN },
    nath: { t: "NathColor data", i: "data", c: NathPage },''')
rep('''      ["Daily", ["today", "machine", "issue", "closings", "live"]],''', '''      ["Daily", ["today", "nath", "machine", "issue", "closings", "live"]],''')
rep('''          "tracker",
          "downloads",
        ],
      ],
    ],
    dyehouse: [''', '''          "tracker",
          "downloads",
          "nath",
        ],
      ],
    ],
    dyehouse: [''')

NATH = r'''
// ================================================================ NathColor (the planner inside NathColor)
function nathMode(x) {
  window.__NATH = x;
  Op.users.t = "People";
  Op.system.t = "Data";
}
function nathSignedOut(to) {
  try {
    for (let k of ["nc.jwt_token", "nc.username", "nc.user", "nc.menuoptionslist"]) localStorage.removeItem(k);
  } catch {}
  try {
    (window.top || window).location.href = to || "/login";
  } catch {
    location.href = to || "/login";
  }
}
var NATH_IMP = {
  orders: "/imports/orders-book", jobcards: "/imports/job-cards-opening", closing: "/imports/job-cards-closing", dyeing: "/imports/dyeing-programs",
  dispatch: "/imports/dispatch", "u2-stock": "/imports/greige-stock-u2", "u3-stock": "/imports/greige-stock-u3",
};
function nathT(iso) {
  if (!iso) return "never";
  let d = new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }) + " " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}
function NathLogin({ nath: x }) {
  let url = (x.login || "/login") + "?next=" + encodeURIComponent(location.pathname + location.search + location.hash);
  s(() => {
    if (x.blocked) return;
    let t = 0;
    try {
      t = Number(sessionStorage.getItem("jki.nathGo") || 0);
      if (Date.now() - t > 60000) {
        sessionStorage.setItem("jki.nathGo", String(Date.now()));
        (window.top || window).location.href = url;
      }
    } catch {}
  }, []);
  return i("div", {
    class: "login",
    children: i("div", {
      class: "box card pad col gap12",
      children: [
        i(Jbrand, { kind: "center" }),
        i("h2", { children: "Sign in with your NathColor account" }),
        x.blocked
          ? i(V, { kind: "warn", children: x.blocked })
          : i("p", { class: "ink2", children: "The planner opens after you sign in to NathColor. TVs and tablets stay signed in for 30 days." }),
        i("div", {
          class: "row wrap gap8",
          children: [
            !x.blocked && i("a", { class: "btn primary", href: url, target: "_top", children: "Sign in to NathColor" }),
            i("a", { class: "btn", href: x.home || "/", target: "_top", children: "NathColor" }),
          ],
        }),
      ],
    }),
  });
}
// Today, step 1
function NathStep({ home: o, user: p, busy: v, setBusy: c, reload: n, toast: a }) {
  let x = o.nath || {},
    od = x.orders,
    k = (od && od.counts) || {},
    go = async () => {
      c("Taking the orders from NathColor...");
      let r = await L("/api/nath/refresh", {});
      c("");
      if (r.ok) {
        let q = r.counts || {};
        a(
          r.changed && r.changed.length
            ? `From NathColor: ${P(q.lines)} order lines, ${P(q.openJobcards)} open job cards${r.changed.includes("G") ? ", the greige stock" : ""} - now Re-plan`
            : "The planner has NathColor's latest data already.",
          "ok",
          9000,
        );
      } else a(r.error, "err", 1e4);
      C(), n();
    };
  return i("div", {
    class: "col gap8 nath-step",
    children: [
      i("div", {
        class: "small muted",
        children: od
          ? [`${P(k.lines)} order lines · ${P(k.openJobcards)} open job cards · taken `, hi(od.at)]
          : "Not taken from NathColor yet.",
      }),
      x.newer && x.newer.length > 0 && i("div", { class: "small nath-newer", children: ["Newer in NathColor: ", x.newer.join(", ")] }),
      i("div", {
        class: "row wrap gap8",
        children: [
          p.role === "planner" && i(U, { kind: "primary", icon: "repeat", onClick: go, disabled: !!v, children: v || "Take from NathColor" }),
          i("a", { class: "btn ghost", href: "#/nath", children: "NathColor data" }),
        ],
      }),
    ],
  });
}
// the 'NathColor data' page
function NathPage({ user: p }) {
  let a = u(),
    { data: o, reload: r } = B("/api/nath", [], { live: !1 }),
    [v, c] = Z(""),
    [pv, setPv] = Z(null),
    [draft, setDraft] = Z(null),
    [draftDay, setDraftDay] = Z(0),
    [complete, setComplete] = Z(false),
    [fullHistory, setFullHistory] = Z(false),
    [historyFrom, setHistoryFrom] = Z(""),
    [reportDate, setReportDate] = Z(""),
    [opt, setOpt] = Z(null);
  if (!o) return i(T, {});
  let x = o.nath || {},
    od = x.orders,
    k = (od && od.counts) || {},
    gd = x.greige,
    gk = (gd && gd.counts) || {},
    pl = p.role === "planner",
    previewDay = pv ? new Date((pv.preview.day-25569)*86400000).toISOString().slice(0,10) : "",
    confirmReasons = !pv ? [] : [
      pv.confirmationError,
      !complete && "Confirm the scope of the ERP pendency report.",
      !fullHistory && "Confirm the dispatch and job card history only after verifying it.",
      !historyFrom && "Enter the actual common history start date.",
      historyFrom && historyFrom>previewDay && "History start date must not be later than the ERP report date."
    ].filter(Boolean),
    canConfirm = pl && !!pv && !v && confirmReasons.length===0,
    op = opt || { ordersFrom: x.ordersFrom, greigeFrom: x.greigeFrom, days: x.days, erpKg: x.erpKg !== !1 },
    take = async (what) => {
      c(what === "greige" ? "Taking the greige stock..." : "Taking the orders from NathColor...");
      let q = await L("/api/nath/refresh", what ? { what } : {});
      c("");
      if (q.ok) a(q.changed && q.changed.length ? "Taken from NathColor: " + q.changed.map((t) => ({ P: "orders", J: "open job cards", G: "greige stock" })[t]).join(", ") : "The planner has NathColor's latest data already.", "ok", 8000);
      else a(q.error, "err", 1e4);
      C(), r();
    },
    preview = async (files) => {
      if (!files.length) return;
      if (!reportDate) {a("Select the actual ERP report date before uploading.","err"); return;}
      setPv(null); setDraft(null); setComplete(false); setFullHistory(false); setHistoryFrom(""); c("Checking ERP pendency eligibility...");
      const q = await zi("/api/nath/pendency/preview", files[0], reportDate);
      c(""); if (q.ok) setPv(q); else a(q.error, "err", 1e4);
    },
    recheck = async () => {
      setDraft(null); c("Rechecking latest ERP imports...");
      const q=await L("/api/nath/pendency/preview");
      c(""); setComplete(false);setFullHistory(false);setHistoryFrom("");
      if(q.ok) {setPv(q);setReportDate(new Date((q.preview.day-25569)*86400000).toISOString().slice(0,10));} else {setPv(null);a(q.error,"err",1e4);}
      r();
    },
    makeDraft = async () => {
      if(!pl || !pv || v) return;
      setDraft(null); c("Generating draft machine plan...");
      try {
        const q=await L("/api/nath/pendency/draft?preview="+encodeURIComponent(pv.preview.id));
        if(q.ok) {setDraft(q);setDraftDay(0);a("Draft forecast generated. Not approved for production.","ok",8000);}
        else a(q.error||"Could not generate draft.","err",10000);
      } catch(e) {a(e.message||"Could not generate draft.","err",10000);} finally {c("");}
    },
    confirm = async () => {
      if(!canConfirm) return;
      c("Confirming ERP pendency...");
      const q = await L("/api/nath/pendency/confirm", {id: pv.preview.id, complete, completeHistory:fullHistory, historyFrom});
      c(""); if (q.ok) {setPv(null); setDraft(null); setComplete(false); a("Snapshot confirmed. Go to Today and Re-plan before issuing.", "ok", 1e4); C(); r();}
      else a(q.error, "err", 1e4);
    },
    save = async () => {
      c("Saving...");
      let q = await L("/api/nath/options", op);
      c("");
      if (q.ok) a("Saved - the next Re-plan takes the data that way.", "ok"), setOpt(null), C(), r();
      else a(q.error, "err", 1e4);
    },
    num = (t, n) => i("div", { children: [i("b", { children: P(n) }), " ", i("span", { class: "muted", children: t })] });
  return i("div", {
    class: "col gap16",
    style: { width: "100%", maxWidth: "none" },
    children: [
      x.ordersFrom !== "upload" && i("div", {class:"card", children:[
        i("div", {class:"hd",children:i("h3",{children:"ERP pendency — upload, reconcile and confirm"})}),
        i("div",{class:"bd col gap12",children:[
          i("div",{class:"small",children:"Upload the complete current Customer Wise Order Pendency for all outstanding orders, including old orders. Balance is delivery demand, not dyeing demand. Open/closed job cards and dispatch history must still agree."}),
          x.pendency ? i("div",{class:"small",children:[i("b",{children:"Active: "}),x.pendency.name," · ",x.pendency.reportDate," · ",P(x.pendency.unique)," unique orders · confirmed by ",x.pendency.confirmedBy]}) : i(V,{kind:"warn",children:"No confirmed snapshot. Official Re-plan and production issue require confirmation. Generate a draft forecast below while resolving ERP exceptions."}),
          pl && i("label",{class:"col gap8 small",children:["Actual ERP report date",i("input",{class:"input",type:"date",value:reportDate,disabled:!!v||!!pv,onInput:e=>setReportDate(e.target.value)}),"Use the actual export date, not the upload date."]}),
          pl && (reportDate ? i(Ii,{label:"Upload Customer Wise Order Pendency (.xls / .xlsx)",accept:".xls,.xlsx",multiple:!1,onFiles:preview,busy:v}) : i(V,{kind:"warn",children:"Select the actual report date to enable upload."})),
          pl && !pv && i(U,{disabled:!!v,onClick:recheck,children:"Recheck saved preview after ERP imports"}),
          pv && i("div",{class:"col gap8",children:[
            i("div",{class:"bold",children:[pv.preview.name," · Sheet: ",pv.preview.sheetName," · ",pv.preview.reportDate," (",pv.preview.dateSource,")"]}),
            i("div",{class:"grid g3 small",children:[num("snapshot Order IDs",pv.preview.unique),num("duplicate IDs",pv.preview.duplicates),num("matched Order Book",pv.counts.snapshotMatched),num("missing Order Book",pv.counts.snapshotMissingMaster),num("eligible candidates",pv.counts.lines),num("review (all history)",pv.counts.historyReview),num("current ERP review",pv.counts.snapshotActiveReview),num("complete opening snapshot",pv.counts.openingSnapshotValid?1:0)]}),
            pv.preview.missingQuantity>0 && i(V,{kind:"warn",children:`${pv.preview.missingQuantity} rows lack quantities in their own order unit. These are withheld for review. Export the full ERP report including KG/other required units; do not relabel metres as KG.`}),
            pv.confirmationError && i(V,{kind:"warn",children:pv.confirmationError}),
            !pv.counts.openingSnapshotValid && i("a",{class:"btn ghost",href:"/imports/job-cards-opening",target:"_top",children:"Open ERP Imports — Open Job Cards"}),
            pv.confirmationError && i("div",{class:"small muted",children:"After importing, return here and use Recheck ERP imports (or Recheck saved preview). No need to upload the same pendency file again within one hour."}),
            pv.counts.snapshotMissingMaster>0 && i(V,{kind:"warn",children:["Import missing Order Book lines before production issue. Preview does not change your active data. ",i("a",{href:"/imports/orders-book",target:"_top",children:"Open Order Book import"})]}),
            pv.counts.snapshotActiveReview>0 && i(V,{kind:"warn",children:`${P(pv.counts.snapshotActiveReview)} current ERP orders require review. Confirmation alone does not permit Issue Plan. Download preview reconciliation for all reasons.`}),
            i("details",{class:"pendency-examples",children:[i("summary",{children:"Preview order examples (expand)"}),i("div",{class:"tablewrap",children:i("table",{class:"t small",children:[i("thead",{children:i("tr",{children:["Order ID","ERP balance","Status","Reason"].map(h=>i("th",{children:h}))})}),i("tbody",{children:pv.examples.map(w=>i("tr",{children:[i("td",{children:w.oid}),i("td",{children:w.erpBalance??"—"}),i("td",{children:w.status}),i("td",{children:w.reason})]}))})]})})]}),
            pl && i("section",{class:"pendency-confirm col gap12","aria-label":"Draft machine plan",children:[
              i("h3",{children:"Draft machine plan — planning only"}),
              i("div",{class:"small muted",children:"Generate a provisional date-wise machine schedule from matched candidates now. This does not confirm the snapshot, reserve stock, update Tracker or issue production."}),
              i(U,{kind:"primary",disabled:!!v,onClick:makeDraft,children:v==="Generating draft machine plan..."?"Generating draft...":"Generate Draft Machine Plan"}),
              draft && i("div",{class:"col gap8",children:[
                i(V,{kind:"warn",children:"DRAFT ONLY — NOT FOR PRODUCTION"}),
                i("div",{class:"grid g3 small",children:[num("candidate orders",draft.candidates),num("orders considered",draft.eligible),num("allocated lots",draft.plannedLots),num("allocated KG",draft.plannedKg),num("current review",draft.review),num("carry orders withheld",draft.carryWithheld)]}),
                i("ul",{class:"pendency-reasons small",children:draft.warnings.map(w=>i("li",{children:w}))}),
                draft.days.length?i(X,{children:[
                  i("label",{class:"col gap8 small",children:["Working date",i("select",{class:"input",value:String(draftDay),onChange:e=>setDraftDay(Number(e.target.value)),children:draft.days.map((d,j)=>i("option",{value:String(j),children:d.label+" — "+d.lots+" lots"}))})]}),
                  i("div",{class:"small bold",children:[draft.days[draftDay].label," · ",draft.days[draftDay].lots," / ",draft.days[draftDay].lotCap," lots · ",P(draft.days[draftDay].kg)," KG"]}),
                  i("div",{class:"tablewrap",children:i("table",{class:"t small",children:[
                    i("thead",{children:i("tr",{children:["Machine",...Array.from({length:draft.days[draftDay].maxB},(_,j)=>"Batch "+(j+1)),"Lots","KG"].map(h=>i("th",{children:h}))})}),
                    i("tbody",{children:draft.days[draftDay].rows.map(m=>i("tr",{children:[i("td",{children:[i("b",{children:m.mc}),i("div",{class:"small muted",children:m.cap+" KG"})]}),...m.cells.map(cell=>i("td",{children:cell.kind==="lot"?i("div",{class:"col gap4",children:[i("b",{children:cell.colour+" · "+P(cell.kg)+" KG"}),i("span",{children:cell.fabric}),i("span",{children:cell.cust}),i("span",{class:"small muted",children:"Order: "+cell.ids})]}):cell.text})),i("td",{children:m.lots}),i("td",{children:P(m.kg)})]}))})
                  ]})})
                ]}):i(V,{kind:"warn",children:"No machine allocations could be generated from the current verified candidates. Review missing ERP evidence and machine settings."})
              ]})
            ]}),
            pl && i("section",{class:"pendency-confirm col gap12","aria-label":"Confirm ERP snapshot",children:[
              i("h3",{children:"Confirm ERP snapshot"}),
              i("div",{class:"small muted",children:"You can select the confirmations independently. They do not override missing imports or approve production. Check only statements that are true."}),
              i("label",{class:"pendency-check",children:[i("input",{id:"pendency-scope",type:"checkbox",disabled:!!v,checked:complete,onChange:e=>setComplete(e.target.checked)}),i("span",{children:"I confirm this ERP export covers all outstanding orders for the relevant production scope, including old pending orders."})]}),
              i("label",{class:"pendency-check",children:[i("input",{id:"pendency-history",type:"checkbox",disabled:!!v,checked:fullHistory,onChange:e=>setFullHistory(e.target.checked)}),i("span",{children:"I verified complete dispatch and closed job card history through the ERP report date, and imported the full current Open Job Cards snapshot."})]}),
              i("label",{class:"col gap8 small",children:["Actual history start date (both dispatch and closed cards)",i("input",{id:"pendency-history-from",class:"input",type:"date",value:historyFrom,max:previewDay,disabled:!!v,onInput:e=>setHistoryFrom(e.target.value),onChange:e=>setHistoryFrom(e.target.value)}),"Enter the later of the two verified export start dates; do not use the report date unless both histories actually start that day."]}),
              i("div",{id:"pendency-confirm-status",role:"status","aria-live":"polite",class:"col gap8",children:confirmReasons.length ? [
                i(V,{kind:"warn",children:[i("b",{children:"Confirmation not ready"}),i("ul",{class:"pendency-reasons",children:confirmReasons.map(reason=>i("li",{children:reason}))})]}),
                pv.confirmationError && i("div",{class:"row wrap gap8",children:[
                  i("a",{class:"btn ghost",href:"/imports/job-cards-opening",target:"_top",children:"Open Job Cards import"}),
                  i("a",{class:"btn ghost",href:"/imports/job-cards-closing",target:"_top",children:"Closed Job Cards import"}),
                  i("a",{class:"btn ghost",href:"/imports/dispatch",target:"_top",children:"Dispatch Register import"})
                ]})
              ] : i("div",{class:"small",children:"Ready to confirm the snapshot. Order-level exceptions may still block production issue."})}),
              i("div",{class:"row wrap gap8",children:[i(U,{kind:"primary",disabled:!canConfirm,"aria-describedby":"pendency-confirm-status",onClick:confirm,children:v==="Confirming ERP pendency..."?"Confirming...":"Confirm snapshot"}),i(U,{disabled:!!v,onClick:recheck,children:"Recheck ERP imports"}),i(U,{disabled:!!v,onClick:()=>{setPv(null);setDraft(null);setComplete(false);setFullHistory(false);setHistoryFrom("")},children:"Close preview"})]})
            ]})
          ]}),
          (pl || p.role === "director") && i("a",{class:"btn ghost",href:"/api/nath/reconciliation.xlsx"+(pv?"?preview="+encodeURIComponent(pv.preview.id):""),children:pv?"Download preview reconciliation (Excel)":"Download active reconciliation (Excel)"})
        ]})
      ]}),
      i("div", {
        class: "grid g2",
        children: [
          i("div", {
            class: "card",
            children: [
              i("div", { class: "hd", children: [i("h3", { class: "grow", children: "Orders and job cards" }),
                pl && x.ordersFrom !== "upload" && i(U, { kind: "primary", icon: "repeat", disabled: !!v, onClick: () => take(), children: v || "Take from NathColor" })] }),
              i("div", {
                class: "bd col gap8",
                children: x.ordersFrom === "upload"
                  ? i(V, { kind: "warn", children: "Set to ERP files: the planner plans from the two ERP files imported on Today (Options below)." })
                  : !od
                    ? i(S, { icon: "data", title: "Not taken yet", children: "Re-plan on Today takes the orders from NathColor (or the button above)." })
                    : i(X, {
                        children: [
                          i("div", { class: "small muted", children: ["Taken ", hi(od.at), " by ", od.by, ` · full Order Book reconciled against confirmed ERP pendency`] }),
                          i("div", {
                            class: "grid g3 small",
                            children: [
                              num("pending order lines", k.lines),
                              num("open job cards", k.openJobcards),
                              num("delivered in full (left out)", k.delivered),
                              num("short closed (left out)", k.shortClosed),
                              num("historical / conflicting orders withheld", k.historyReview),
                              num("kg from the dyeing schedule", k.kgDs),
                              num("kg from the job cards", k.kgJobcard),
                              num("kg calculated", k.kgCalculated),
                              num("backer job cards (not upper)", k.backerJobcards),
                              k.olderCopies > 0 && num("older Order Book copies skipped", k.olderCopies),
                            ],
                          }),
                          (od.warnings || []).map((w) => i(V, { kind: "warn", children: w })),
                        ],
                      }),
              }),
            ],
          }),
          i("div", {
            class: "card",
            children: [
              i("div", { class: "hd", children: [i("h3", { class: "grow", children: "Greige stock" }),
                (pl || p.role === "greige") && x.greigeFrom !== "upload" && i(U, { icon: "repeat", disabled: !!v, onClick: () => take("greige"), children: "Take it now" })] }),
              i("div", {
                class: "bd col gap8",
                children: x.greigeFrom === "upload"
                  ? i(V, { kind: "warn", children: "Set to an Excel file: the greige stock report imported on Greige stock (Options below)." })
                  : !gd
                    ? i(S, { icon: "box", title: "Not taken yet", children: "NathColor's Greige Stock U-2 and U-3 - the planner takes a new stock by itself." })
                    : i(X, {
                        children: [
                          i("div", { class: "small muted", children: ["Taken ", hi(gd.at), " · a new stock in NathColor is taken by itself"] }),
                          i("div", {
                            class: "grid g2 small",
                            children: [num(`U-2 rows · ${R(gk.u2Kg)} kg`, gk.u2), num(`U-3 rows · ${R(gk.u3Kg)} kg`, gk.u3),
                              gk.unmapped > 0 && num("U-2 names without an ERP name", gk.unmapped)],
                          }),
                          (gd.warnings || []).map((w) => i(V, { kind: "warn", children: w })),
                          i("a", { class: "small", href: "#/stock", children: "Open the stock report" }),
                        ],
                      }),
              }),
            ],
          }),
        ],
      }),
      i("div", {
        class: "card",
        children: [
          i("div", { class: "hd", children: i("h3", { children: "NathColor's reports" }) }),
          i("div", {
            class: "bd",
            children: i("div", {
              class: "tablewrap",
              children: i("table", {
                class: "t",
                children: [
                  i("thead", { children: i("tr", { children: [i("th", { children: "Report" }), i("th", { children: "Last imported into NathColor" }), i("th", { children: "" })] }) }),
                  i("tbody", {
                    children: (x.imports || []).map((m) =>
                      i("tr", {
                        children: [
                          i("td", { children: m.label }),
                          i("td", { class: m.at ? "" : "muted", children: nathT(m.at) }),
                          i("td", { children: NATH_IMP[m.module] && i("a", { href: NATH_IMP[m.module], target: "_top", children: "Import in NathColor" }) }),
                        ],
                      }),
                    ),
                  }),
                ],
              }),
            }),
          }),
        ],
      }),
      i("div", {
        class: "card",
        children: [
          i("div", { class: "hd", children: i("h3", { children: "Kg of an order line" }) }),
          i("div", {
            class: "bd col gap8 small",
            children: [
              i("div", { children: [i("b", { children: "1. ERP kg: " }), "a lot on an open job card - the job card's KGS; the rest of the order - the dyeing schedule's kg (kg per metre of the schedule), else the job cards' kg per metre."] }),
              i("div", { children: [i("b", { children: "2. No ERP kg: " }), `calculated (metres x width x GSM) + ${x.kgExtraLam ?? 18}% for laminated fabric, + ${x.kgExtraFab ?? 5}% for fabric only (Product of the order).`] }),
              i("div", { children: [i("b", { children: "3. Engineered (pairs): " }), "pairs per kg (Settings - ENGINE 10 pairs = 1 kg). KGS orders: the ordered kg."] }),
              pl && i("a", { href: "#/settings", children: "Change the % in Settings" }),
            ],
          }),
        ],
      }),
      pl &&
        i("div", {
          class: "card",
          children: [
            i("div", { class: "hd", children: i("h3", { children: "Options" }) }),
            i("div", {
              class: "bd col gap12",
              children: [
                i(N, { label: "Orders and job cards from", children: i(pi, { value: op.ordersFrom, onChange: (t) => setOpt({ ...op, ordersFrom: t }),
                  options: [["nathcolor", "NathColor"], ["upload", "ERP files (Today)"]] }) }),
                i(N, { label: "Greige stock from", children: i(pi, { value: op.greigeFrom, onChange: (t) => setOpt({ ...op, greigeFrom: t }),
                  options: [["nathcolor", "NathColor U-2 + U-3"], ["upload", "Excel file"]] }) }),
                i(N, { label: "Diagnostic comparison lookback (days)", hint: "Legacy diagnostic comparison only. Confirmed ERP pendency mode checks all Order Book dates; historical production evidence is still required.",
                  children: i("input", { class: "input", inputMode: "numeric", style: { maxWidth: "120px" }, value: op.days, onInput: (t) => setOpt({ ...op, days: t.target.value }) }) }),
                i("label", { class: "row gap8 small", children: [i("input", { type: "checkbox", checked: op.erpKg, onChange: (t) => setOpt({ ...op, erpKg: t.target.checked }) }),
                  "Use the ERP kg (dyeing schedule / job cards) - off: every kg calculated"] }),
                i("div", { class: "row gap8", children: [i(U, { kind: "primary", disabled: !opt || !!v, onClick: save, children: "Save" }), opt && i(U, { onClick: () => setOpt(null), children: "Cancel" })] }),
              ],
            }),
          ],
        }),
    ],
  });
}
// Greige stock page: from NathColor
function NathStock({ user: p, reload: rl, upload }) {
  let a = u(),
    { data: o, reload: r } = B("/api/nath", [], { live: !1 }),
    [v, c] = Z("");
  if (!o) return i(T, {});
  let x = o.nath || {};
  if (x.greigeFrom === "upload") return upload;
  let gd = x.greige,
    gk = (gd && gd.counts) || {},
    im = (m) => (x.imports || []).find((t) => t.module === m) || {},
    take = async () => {
      c("Taking the stock...");
      let q = await L("/api/nath/refresh", { what: "greige" });
      c("");
      if (q.ok) a(q.changed && q.changed.includes("G") ? "The new greige stock is taken." : "The planner has NathColor's latest stock already.", "ok", 8000);
      else a(q.error, "err", 1e4);
      C(), r(), rl && rl();
    };
  return i("div", {
    class: "card nath-stock",
    children: i("div", {
      class: "bd col gap8",
      children: [
        i("div", { class: "bold", children: "From NathColor - Greige Stock U-2 + U-3" }),
        i("div", { class: "small muted", children: [`U-2 imported ${nathT(im("u2-stock").at)} · U-3 imported ${nathT(im("u3-stock").at)}`,
          gd ? ` · ${P(gk.u2)} + ${P(gk.u3)} rows` : ""] }),
        i("div", { class: "small muted", children: "A new stock imported in NathColor is taken by the planner by itself (within 2 minutes)." }),
        i("div", {
          class: "row wrap gap8",
          children: [
            i(U, { icon: "repeat", disabled: !!v, onClick: take, children: v || "Take it now" }),
            i("a", { class: "btn ghost", href: NATH_IMP["u2-stock"], target: "_top", children: "Import U-2" }),
            i("a", { class: "btn ghost", href: NATH_IMP["u3-stock"], target: "_top", children: "Import U-3" }),
          ],
        }),
      ],
    }),
  });
}
// People: NathColor accounts
function WrN(p) {
  return window.__NATH ? i(NathPeople, p) : i(Wr, p);
}
function NathPeople({ user: p }) {
  let a = u(),
    { data: o, reload: r } = B("/api/users", [], { live: !1 }),
    [v, c] = Z("");
  if (!o) return i(T, {});
  let save = async (w, ch) => {
      c(String(w.id));
      let q = await L("/api/users/save", { id: w.id, ...ch });
      c("");
      if (q.ok) a(`${w.name}: saved`, "ok");
      else a(q.error, "err", 9000);
      r();
    },
    nr = o.nathRoles || {};
  return i("div", {
    class: "col gap16",
    style: { maxWidth: "1100px" },
    children: [
      i("div", {
        class: "card",
        children: [
          i("div", { class: "hd", children: i("div", { class: "grow", children: [i("h3", { children: "People" }),
            i("div", { class: "small muted", children: "People sign in with their NathColor account. The first time they open the planner they are added here with the planner role of their NathColor role - change it here (a planner role set here stays)." })] }) }),
          i("div", {
            class: "bd",
            children: i("div", {
              class: "tablewrap",
              children: i("table", {
                class: "t",
                children: [
                  i("thead", { children: i("tr", { children: ["Name", "NathColor", "Planner role", "Merchandiser name", "On", "Last sign-in"].map((h) => i("th", { children: h })) }) }),
                  i("tbody", {
                    children: o.users.map((w) =>
                      i("tr", {
                        class: w.active ? "" : "muted",
                        children: [
                          i("td", { children: [i("b", { children: w.name }), !w.ext && i("div", { class: "tiny muted", children: "from the planner computer - not signed in to NathColor yet" })] }),
                          i("td", { class: "small", children: [w.email || "-", w.nath_role && i("div", { class: "tiny muted", children: `role ${w.nath_role} -> ${Ui[nr[w.nath_role]] || "Director"}` })] }),
                          i("td", {
                            children: i("select", {
                              class: "input",
                              disabled: v === String(w.id),
                              value: w.role_set || !w.ext ? w.role : "",
                              onChange: (t) => save(w, t.target.value ? { role: t.target.value } : { nathRole: !0 }),
                              children: [
                                w.ext && i("option", { value: "", children: `As NathColor (${Ui[nr[w.nath_role]] || "Director"})` }),
                                ...Object.entries(o.roles).map(([k, t]) => i("option", { value: k, children: t })),
                              ],
                            }),
                          }),
                          i("td", {
                            children: w.role === "merch"
                              ? i("input", { class: "input", defaultValue: w.merch || "", onBlur: (t) => t.target.value !== (w.merch || "") && save(w, { merch: t.target.value }) })
                              : i("span", { class: "muted", children: "-" }),
                          }),
                          i("td", { children: i("input", { type: "checkbox", checked: !!w.active, disabled: w.id === p.id, onChange: (t) => save(w, { active: t.target.checked }) }) }),
                          i("td", { class: "small muted", children: w.last_login ? new Date(w.last_login * 1000).toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-" }),
                        ],
                      }),
                    ),
                  }),
                ],
              }),
            }),
          }),
        ],
      }),
      i(V, { kind: "info", children: "NathColor role -> planner role: admin, dyeing = Planner · jobcard, unit2, unit3 = Greige / lot making · recipe = Lab dip · closing = Finishing · order = Merchandiser · billing, yarn = Director (view only)." }),
    ],
  });
}
// Data: the planner computer's data (planner.db) -> NathColor, one time
function NathRestore({ user: p }) {
  let a = u(),
    o = vi(),
    [v, c] = Z(""),
    go = async (f) => {
      if (!f.length) return;
      if (!(await o({ title: "Replace the planner's data with " + f[0].name + "?", danger: !0, yes: "Yes, take it over",
        text: "Settings, machines, colours, rules, holds, issued days, tracker, closings, stages, re-dye list and the rest are taken from the file. The people of NathColor stay. Download a copy first (Download a backup copy)." })))
        return;
      c("Taking over " + f[0].name + "...");
      // sent compressed (a planner.db is mostly text): smaller than the upload limit of the web host
      let body = f[0],
        gz = !1;
      try {
        if (window.CompressionStream) {
          body = await new Response(f[0].stream().pipeThrough(new CompressionStream("gzip"))).blob();
          gz = !0;
        }
      } catch {
        body = f[0];
      }
      let q = await fetch("/api/system/restore", {
        method: "POST",
        credentials: "same-origin",
        body,
        headers: { "x-jki": "1", "x-file-name": encodeURIComponent(f[0].name), "content-type": "application/octet-stream", ...(gz ? { "x-gzip": "1" } : {}) },
      })
        .then((t) => t.json())
        .catch(() => ({ ok: !1, error: "Upload failed - cannot reach NathColor." }));
      c("");
      if (q.ok) a("Taken over: " + Object.entries(q.counts).filter(([k, n]) => n > 0).map(([k, n]) => `${k} ${P(n)}`).join(", "), "ok", 12000), C();
      else a(q.error, "err", 12000);
    };
  return i("div", {
    class: "card",
    children: [
      i("div", { class: "hd", children: i("div", { class: "grow", children: [i("h3", { children: "Take over the planner computer's data (one time)" }),
        i("div", { class: "small muted", children: "planner.db from the data folder of JKI Dyeing Planner 1.5.x (or a backup .db): issued days, tracker, closings, stages, holds, rules, machines, settings - the planner goes on from where it is." })] }) }),
      i("div", { class: "bd", children: i("div", { style: { maxWidth: "520px" }, children: i(Ii, { label: "planner.db", multiple: !1, accept: ".db,.sqlite", onFiles: go, busy: v }) }) }),
    ],
  });
}
'''
rep('''var Op = {''', NATH + '''var Op = {''')
# Direct full-report forecast + existing production mode (explicit mode change).
s = s.replace('label: "Today\'s 2 ERP files (+ greige stock report)",', 'label: "Order Pendency + Open Job Cards", accept: ".html,.htm,.xls,.xlsx,.xlsm",')
s = s.replace('accept: ".xlsx,.xls,.xlsm",', 'accept: ".xlsx,.xls,.xlsm,.html,.htm",', 1)
s = s.replace('label:"Upload Customer Wise Order Pendency (.xls / .xlsx)",accept:".xls,.xlsx"', 'label:"Upload Customer Wise Order Pendency",accept:".html,.htm,.xls,.xlsx"')
s = s.replace('      x.ordersFrom !== "upload" && i("div", {class:"card", children:[\n        i("div", {class:"hd",children:i("h3",{children:"ERP pendency — upload, reconcile and confirm"})}),', '''      pl && i(FullPendencyQuick,{mode:x.ordersFrom, reload:r}),
      pl && x.ordersFrom === "upload" && i(DirectProductionPanel,{data:x,reload:r}),
      x.ordersFrom !== "upload" && i("details", {class:"card nath-advanced", children:[
        i("summary", {class:"hd",children:i("h3",{children:"Advanced NathColor reconciliation"})}),''')
s = s.replace('"NathColor data" }),','"Planning data" }),')
# keep role gate and source settings intact; forecast response never saved as official plan.
s = s.replace('function NathPage({ user: p }) {', r'''function FullPendencyQuick({mode,reload,draftOnly=false}) {
  const toast=u(), [busy,setBusy]=Z(false), [result,setResult]=Z(null), [error,setError]=Z(""), [day,setDay]=Z(0), [file,setFile]=Z(null);
  const preview=async files=>{
    if(!files?.[0]||busy)return;
    setBusy(true);setError("");setResult(null);setFile(null);setDay(0);
    try {const q=await zi("/api/nath/pendency/full-forecast",files[0]);if(q.ok){setResult(q);setFile(files[0]);}else setError(q.error||"Unable to read report.");}catch(e){setError(e.message);}finally{setBusy(false);}
  };
  const useReport=async()=>{
    if(!file||busy)return;
    if(mode!=="upload" && !window.confirm("Switch the shared planner order source to direct ERP files? Existing issued days are retained. Upload current Open Job Cards before Re-plan."))return;
    setBusy(true);setError("");
    try {
      const q=await zi("/api/nath/pendency/full-activate",file);if(!q.ok)throw new Error(q.error);
      toast(q.unchanged?"This report is already saved.":"Pendency saved.","ok",4000);setFile(null);setResult(null);C();reload();
    }catch(e){setError(e.message||"Import failed.");}finally{setBusy(false);}
  };
  const d=result?.days?.[day];
  return i("section",{class:"card full-pendency-quick",children:[
    i("div",{class:"hd",children:[i("h3",{class:"grow",children:"Order Pendency"}),i("span",{class:"small muted",children:mode==="upload"?"ERP files":"NathColor integration"})]}),
    i("div",{class:"bd col gap12",children:[
      i(Ii,{label:"Upload full Order Pendency",accept:".html,.htm,.xls,.xlsx,.xlsm",multiple:false,busy,onFiles:preview}),
      busy&&i("div",{role:"status",class:"small muted",children:"Processing…"}),error&&i(V,{kind:"warn",children:error}),
      result&&i("div",{class:"col gap12",children:[
        i("div",{class:"row wrap gap8",children:[i("b",{children:result.reportDate}),i("span",{class:"small muted",children:(result.unit||"Unit not specified")+" · Draft only"})]}),
        i("div",{class:"quick-metrics",children:[["Orders",result.orders],["Fresh demand rows",result.positive],["Planned lots",result.plannedLots],["Planned KG",result.plannedKg]].map(([label,value])=>i("div",{children:[i("div",{class:"small muted",children:label}),i("strong",{children:P(value)})]},label))}),
        i("div",{class:"small muted",children:`${P(result.open)} open-reference orders · ${P(result.nonDyeingOrConversion)} scope/conversion exceptions · ${P(result.unallocated)} unallocated lots. Draft excludes open job cards and other commitments; not for production.`}),
        !!result.review?.length && i("details",{children:[i("summary",{class:"small",children:"Review fabric / conversion exceptions"}),i("div",{class:"tablewrap direct-exception-table",children:i("table",{class:"t",children:[i("thead",{children:i("tr",{children:["Order ID","Fabric","Qty","Reason"].map(h=>i("th",{children:h},h))})}),i("tbody",{children:result.review.map((e,j)=>i("tr",{children:[i("td",{children:e.orderId}),i("td",{children:e.fabric}),i("td",{children:P(e.quantity)+" "+e.uom}),i("td",{children:e.reason})]},j))})]})})]}),
        d&&i("div",{class:"col gap8",children:[i("div",{class:"row wrap gap8",children:[i("select",{class:"input",value:String(day),"aria-label":"Machine plan date",onChange:e=>setDay(Number(e.target.value)),children:result.days.map((x,j)=>i("option",{value:String(j),children:x.label},j))}),i("b",{children:`${d.lots} lots · ${P(d.kg)} KG`})]}),i("div",{class:"tablewrap",children:i("table",{class:"t quick-machine",children:[i("thead",{children:i("tr",{children:["Machine",...Array.from({length:d.maxB},(_,j)=>"Batch "+(j+1)),"KG"].map(h=>i("th",{children:h},h))})}),i("tbody",{children:d.rows.map(m=>i("tr",{children:[i("td",{children:m.mc}),...m.cells.map((cell,j)=>i("td",{children:cell.kind==="lot"?i("div",{class:"col gap4",children:[i("b",{children:cell.colour+" · "+P(cell.kg)+" KG"}),i("span",{children:cell.fabric}),i("span",{class:"small muted",children:cell.ids})]}):cell.text},j)),i("td",{children:P(m.kg)})]},m.mc))})]})})]}),
        !draftOnly&&i("div",{class:"row wrap gap8",children:[i(U,{kind:"primary",disabled:busy,onClick:useReport,children:"Use report for production planning"}),i("a",{class:"btn ghost",href:"#/machine",children:"Current machine plan"})]}),
        !draftOnly&&i("div",{class:"small muted",children:"Save the report to use it for production planning."})
      ]})
    ]})
  ]});
}
function DirectProductionPanel({data,reload}) {
  const toast=u(),[busy,setBusy]=Z(""),[error,setError]=Z("");
  const ready=data.readiness||{}, files=data.directFiles||{}, manualStock=data.greigeFrom==="upload";
  const open=async selected=>{
    if(!selected?.[0]||busy)return;
    setBusy("opening");setError("");
    try{const q=await zi("/api/nath/pendency/full-open",selected[0]);if(!q.ok)throw new Error(q.error);toast(q.unchanged?"Open Job Cards unchanged.":`${P(q.allocations)} open allocations saved.`,"ok");if(q.coverage&&!q.coverage.ok){setFailed({...failed,[kind]:true});setError(q.coverage.error);}C();reload();}catch(e){setError(e.message);}finally{setBusy("");}
  };
  const generate=async()=>{
    if(busy||!ready.pendency||!ready.opening||!ready.stock||ready.error)return;
    setBusy("planning");setError("");
    try{const q=await L("/api/plan/run",{reason:"Direct ERP planning"});if(!q.ok)throw new Error(q.error);C();toast("Machine plan updated.","ok");location.hash="#/machine";}catch(e){setError(e.message);}finally{setBusy("");}
  };
  const status=(name,ok,description)=>i("div",{class:"direct-status-item",children:[i("div",{class:"row gap8 wrap",children:[i("strong",{class:"grow",children:name}),i("span",{class:ok?"direct-ready":"direct-missing",children:ok?"Current":"Required"})]}),i("div",{class:"small muted",children:description||"Not uploaded"})]},name);
  return i("section",{class:"card full-pendency-quick",children:[
    i("div",{class:"hd",children:i("h3",{children:"Production planning"})}),
    i("div",{class:"bd col gap12",children:[
      i("div",{class:"direct-status-grid",children:[status("Order Pendency",ready.pendency,files.P?.report_date),status("Open Job Cards",ready.opening,files.J?.name),status("Greige Stock",ready.stock,manualStock?files.G?.name:"ERP Imports · U-2 + U-3")]}),
      i(Ii,{label:"Upload complete Open Job Cards",accept:".html,.htm,.xls,.xlsx,.xlsm",multiple:false,busy:!!busy,onFiles:open}),
      i("div",{class:"row wrap gap8",children:manualStock?[i("a",{class:"btn ghost",href:"#/stock",children:"Upload Greige Stock"})]:[i("a",{class:"btn ghost",href:"/imports/greige-stock-u2",target:"_top",children:"Update U-2 stock"}),i("a",{class:"btn ghost",href:"/imports/greige-stock-u3",target:"_top",children:"Update U-3 stock"})]}),
      (error||ready.error)&&i(V,{kind:"warn",children:error||ready.error}),
      !error&&Object.values(failed).some(Boolean)&&i(V,{kind:"warn",children:"Retry the failed report upload before generating a plan."}),
      review&&i("section",{class:"opening-review col gap12",children:[
        (error||review.error)&&i(V,{kind:"warn",children:error||review.error}),
        i("div",{class:"row wrap gap8",children:[i("strong",{class:"grow",children:"Open Job Cards review"}),i("span",{class:"direct-missing",children:"Production blocked"})]}),
        i("div",{class:"quick-metrics",children:[["Rows read",review.sourceRows],["Combined rows",review.combinedCount],["Missing refs",review.coverage?.missing],["Unmatched orders",review.coverage?.orphan],["Open / closed conflicts",review.coverage?.conflicts]].map(([label,value])=>i("div",{children:[i("div",{class:"small muted",children:label}),i("strong",{children:P(value??0)})]},label))}),
        i("div",{class:"small",children:"Original report preserved. Combined KG cannot be assigned to individual lots without ERP evidence. Re-export synchronized reports or obtain the exact lot-wise allocation."}),
        i("details",{children:[i("summary",{class:"small",children:"View combined lot rows and reconciliation exceptions"}),i("div",{class:"tablewrap direct-exception-table",children:i("table",{class:"t",children:[i("thead",{children:i("tr",{children:["ERP S.No.","Order ID","Job card","Lot reference","Quantity","KG"].map(h=>i("th",{children:h},h))})}),i("tbody",{children:(review.combined||[]).map((r,j)=>i("tr",{children:[r.serialNo??r.row,r.orderId,r.jobCard,r.lot,r.quantity,r.kg].map((v,k)=>i("td",{children:String(v??"")},k))},j))})]})}),i("div",{class:"small muted",children:"Missing refs (first 100): "+(review.missingDetails||[]).map(x=>x.orderId+" / "+x.lot).join(", ")}),i("div",{class:"small muted",children:"Unmatched orders (first 100): "+(review.orphanDetails||[]).join(", ")}),i("div",{class:"small muted",children:"Open/closed conflicts (first 100): "+(review.conflictDetails||[]).map(x=>x.orderId+" / "+x.lot).join(", ")})]}),
        preview?.ok&&i("section",{class:"col gap8",children:[i("strong",{children:"Partial machine forecast — draft only"}),i("div",{class:"small muted",children:`${P(preview.retainedOrders)} orders retained · ${P(preview.withheldOrders)} orders withheld · ${P(preview.openingRows)} opening rows used. Unresolved load, stock and other commitments are not fully accounted for. No production plan saved.`}),i("div",{class:"quick-metrics",children:[["Forecast lots",preview.plannedLots],["Forecast KG",preview.plannedKg],["Plan days",preview.totalDays]].map(([label,value])=>i("div",{children:[i("div",{class:"small muted",children:label}),i("strong",{children:P(value)})]},label))}),previewDay&&i("details",{children:[i("summary",{class:"small",children:"View draft machine allocation"}),i("select",{class:"input",value:String(reviewDay),"aria-label":"Draft machine plan date",onChange:e=>setReviewDay(Number(e.target.value)),children:preview.days.map((d,j)=>i("option",{value:String(j),children:d.label},j))}),i("div",{class:"tablewrap",children:i("table",{class:"t quick-machine",children:[i("thead",{children:i("tr",{children:["Machine",...Array.from({length:previewDay.maxB},(_,j)=>"Batch "+(j+1)),"KG"].map(h=>i("th",{children:h},h))})}),i("tbody",{children:previewDay.rows.map(m=>i("tr",{children:[i("td",{children:m.mc}),...m.cells.map((c,j)=>i("td",{children:c.kind==="lot"?i("div",{class:"col gap4",children:[i("b",{children:c.colour+" · "+P(c.kg)+" KG"}),i("span",{children:c.fabric}),i("span",{class:"small muted",children:c.ids})]}):c.text},j)),i("td",{children:P(m.kg)})]},m.mc))})]})})]})]}),
        preview&&!preview.ok&&i(V,{kind:"warn",children:preview.error||"Draft could not be generated."})
      ]}),
      !ready.stock&&i("div",{class:"small muted",children:"Update today's greige stock before production planning."}),
      i("div",{class:"row wrap gap8",children:[i(U,{kind:"primary",disabled:!!busy||!ready.pendency||!ready.opening||!ready.stock||!!ready.error,onClick:generate,children:busy==="planning"?"Planning…":"Generate / Re-plan"}),i("a",{class:"btn ghost",href:"#/issue",children:"Issue Plan"}),i("a",{class:"btn ghost",href:"#/closings",children:"Production closing"})]})
    ]})
  ]});
}
function NathPage({ user: p }) {''')
# Make the direct workflow discoverable from Today and the existing navigation.
s = s.replace('nath: { t: "NathColor data", i: "data", c: NathPage }','nath: { t: "Planning Data", i: "data", c: NathPage }')
s = s.replace('children: v || "Take from NathColor" }),\n          i("a", { class: "btn ghost", href: "#/nath", children: "Planning data" })','children: v || "Sync NathColor" }),\n          i("a", { class: "btn primary", href: "#/nath", children: "Upload full Order Pendency" })')

# Compact direct-planning workspace; legacy integration retains its own controls.
s=s.replace('      pl && i(FullPendencyQuick,{mode:x.ordersFrom, reload:r}),','      pl && x.ordersFrom !== "upload" && i(FullPendencyQuick,{mode:x.ordersFrom, reload:r}),')
s=s.replace('      i("div", {\n        class: "grid g2",\n        children: [\n          i("div", {\n            class: "card",\n            children: [\n              i("div", { class: "hd", children: [i("h3", { class: "grow", children: "Orders and job cards" })','      x.ordersFrom !== "upload" && i("div", {\n        class: "grid g2",\n        children: [\n          i("div", {\n            class: "card",\n            children: [\n              i("div", { class: "hd", children: [i("h3", { class: "grow", children: "Orders and job cards" })')
for title in ["NathColor's reports", "Kg of an order line", "Options"]:
    old='i("div", {\n'+('          ' if title=='Options' else '        ')+'class: "card",\n'+('          ' if title=='Options' else '        ')+'children: [\n'+('            ' if title=='Options' else '          ')+'i("div", { class: "hd", children: i("h3", { children: "'+title+'" }) }),'
    new=old.replace('i("div", {','i("details", {',1).replace('class: "card"','class: "card nath-advanced"',1).replace('i("div", { class: "hd"','i("summary", { class: "hd"',1).replace('"'+title+'"','"'+({'Options':'Data source settings',"NathColor's reports":'ERP import history','Kg of an order line':'Weight calculation rules'}[title])+'"')
    assert s.count(old)==1,(title,s.count(old));s=s.replace(old,new)
s=s.replace('children: o.nath && o.nath.ordersFrom !== "upload" ? "Orders from NathColor" : "Import ERP files"','children: o.nath && o.nath.ordersFrom !== "upload" ? "Orders from NathColor" : "Planning data"')
a,b=outer_call('label: "Order Pendency + Open Job Cards",')
s=s[:a]+'(o.nath ? i("a", {class:"btn ghost",href:"#/nath",children:"Update planning data"}) : '+s[a:b]+')'+s[b:]
s=s.replace('disabled: !!v || (!d.P && !(o.nath && o.nath.ordersFrom !== "upload")),','disabled: !!v || (o.nath?.ordersFrom === "upload" && !!o.nath?.readiness && (!o.nath.readiness.pendency || !o.nath.readiness.opening || !o.nath.readiness.stock || !!o.nath.readiness.error)) || (!d.P && !(o.nath && o.nath.ordersFrom !== "upload")),')
# Replace direct production panel. File selection is a deliberate save action; draft is optional.
a=s.index('function DirectProductionPanel({data,reload}) {');b=s.index('function NathPage({ user: p }) {',a)
s=s[:a]+r'''function DraftMachinePage() {
  const {data:demand,loading,error,reload}=B("/api/nath/pendency/saved-forecast",[],{live:false});
  const [selected,setDemandDay]=Z(0);
  const [machine,setMachine]=Z("");
  const days=demand?.days||[], demandDay=Math.min(Math.max(0,selected),Math.max(0,days.length-1)), day=days[demandDay];
  if(loading)return i(T,{});
  if(!demand?.ok)return i("section",{class:"card bd col gap12 machine-workspace",children:[i("h3",{children:"No machine plan available"}),i("div",{class:"small muted",children:error||"Upload Full Order Pendency to generate a machine plan."}),i("div",{class:"row wrap gap8",children:[i("a",{class:"btn primary",href:"#/nath",children:"Planning Data"}),i(U,{kind:"outline",onClick:reload,children:"Retry"})]})]});
  const rows=day?.rows||[], selectedMachine=rows.some(m=>m.mc===machine)?machine:"";
  const visible=selectedMachine?rows.filter(m=>m.mc===selectedMachine):rows;
  return i("section",{class:"card machine-workspace draft-machine-view col gap12",children:[
    i("header",{class:"machine-heading",children:[i("div",{class:"grow",children:[i("h2",{children:"Machine plan — draft only"}),i("div",{class:"small muted",children:demand.reportDate?`ERP report: ${demand.reportDate}`:"ERP report date unavailable"})]}),i("div",{class:"row wrap gap8",children:[i("a",{class:"btn outline",href:"#/nath",children:"Planning Data"}),demand.hasSavedPlan&&i("a",{class:"btn outline",href:"#/machine",children:"Saved production plan"})]})]}),
    i(V,{kind:"warn",children:"Draft only. Stock and existing production load are not fully verified. Unallocated slots are not confirmed free machines."}),
    demand.productionReason&&i("details",{class:"machine-review",children:[i("summary",{children:"Why production issue is blocked"}),i("div",{class:"small muted",children:demand.productionReason})]}),
    demand.productionAction?.kind==="setup"&&i("div",{class:"production-next-action",children:[i("a",{class:"btn outline",href:"#/settings/erp",children:"Resolve production readiness"})]}),
    demand.productionAction?.kind==="closing"&&i("a",{class:"btn outline",href:"#/closings",children:"Complete production closing"}),
    i("div",{class:"quick-metrics",children:[["Orders",demand.orders],["Fresh demand rows",demand.positive],["Forecast lots",demand.plannedLots],["Forecast KG",demand.plannedKg]].map(([label,value])=>i("div",{children:[i("div",{class:"small muted",children:label}),i("strong",{children:P(value??0)})]},label))}),
    i("div",{class:"small muted",children:`${P(demand.open)} orders with open refs · ${P(demand.nonDyeingOrConversion)} conversion / scope exceptions · ${P(demand.unallocated)} unallocated lots`}),
    !!demand.review?.length&&i("details",{class:"machine-review",children:[i("summary",{children:"Orders needing review"}),demand.nonDyeingOrConversion>demand.review.length&&i("div",{class:"small muted",children:`Showing ${demand.review.length} of ${demand.nonDyeingOrConversion} exceptions.`}),i("div",{class:"tablewrap direct-exception-table",tabIndex:0,"aria-label":"Order exceptions",children:i("table",{class:"t",children:[i("thead",{children:i("tr",{children:["Order ID","Fabric","Qty","Reason"].map(h=>i("th",{scope:"col",children:h},h))})}),i("tbody",{children:demand.review.map((e,j)=>i("tr",{children:[e.orderId,e.fabric,P(e.quantity)+" "+e.uom,e.reason].map((v,k)=>i("td",{children:String(v??"")},k))},j))})]})})]}),
    demand.totalDays>days.length&&i("div",{class:"small muted",children:`Showing first ${days.length} of ${demand.totalDays} forecast days.`}),
    !day&&i("div",{class:"small muted",children:"No eligible batches in this forecast."}),
    day&&i("div",{class:"col gap12",children:[
      i("div",{class:"machine-toolbar",children:[i("div",{class:"machine-date-controls",children:[i(U,{kind:"outline",disabled:demandDay===0,onClick:()=>setDemandDay(demandDay-1),children:"Previous"}),i("select",{class:"input","aria-label":"Forecast date",value:String(demandDay),onChange:e=>setDemandDay(Number(e.target.value)),children:days.map((d,j)=>i("option",{value:String(j),children:d.label},j))}),i(U,{kind:"outline",disabled:demandDay>=days.length-1,onClick:()=>setDemandDay(demandDay+1),children:"Next"})]}),i("select",{class:"input machine-filter","aria-label":"Filter machines",value:selectedMachine,onChange:e=>setMachine(e.target.value),children:[i("option",{value:"",children:"All machines"}),...rows.map(m=>i("option",{value:m.mc,children:m.mc},m.mc))]})]}),
      i("div",{class:"machine-day-summary",children:[i("strong",{children:day.label}),i("span",{children:`${P(day.lots??rows.reduce((n,m)=>n+m.cells.filter(c=>c.kind==="lot").length,0))} lots · ${P(day.kg??rows.reduce((n,m)=>n+(m.kg||0),0))} KG`})]}),
      i("div",{class:"tablewrap machine-table-scroll",tabIndex:0,"aria-label":"Draft machine schedule",children:i("table",{class:"t quick-machine responsive-machine-grid",children:[i("thead",{children:i("tr",{children:["Machine",...Array.from({length:day.maxB},(_,j)=>"Batch "+(j+1)),"KG"].map(h=>i("th",{scope:"col",children:h},h))})}),i("tbody",{children:visible.map(m=>i("tr",{children:[i("td",{class:"machine-name",children:[i("strong",{children:m.mc}),m.cap&&i("span",{class:"small muted",children:P(m.cap)+" KG capacity"})]}),...m.cells.map((cell,j)=>i("td",{"data-label":"Batch "+(j+1),class:cell.kind==="none"?"machine-none":"machine-batch",children:cell.kind==="lot"?i("div",{class:"machine-lot col gap4",children:[i("b",{children:cell.colour+" · "+P(cell.kg)+" KG"}),i("span",{children:cell.fabric}),i("span",{class:"small muted",children:cell.ids})]}):i("span",{class:"machine-slot-state",children:String(cell.text??"").replace(/^FREE/i,"Unallocated")})},j)),i("td",{class:"machine-total","data-label":"Total KG",children:P(m.kg)})]},m.mc))})]})})
    ]})
  ]});
}
function PlanningSetupPanel({data,reload}) {
  const toast=u(),[busy,setBusy]=Z(""),[error,setError]=Z("");
  const ready=data.readiness||{}, review=data.openingReview, direct=data.ordersFrom==="upload"||data.ordersFrom==null;
  const scope=data.capacityScope, approval=data.capacityApproval, capacityActive=ready.openingMode==="capacity";
  const saveCapacity=async(revoke=false)=>{
    if(busy||(!revoke&&(!scope||!ready.pendency)))return;
    setBusy("capacity");setError("");
    try{const q=await L("/api/nath/pendency/capacity",revoke?{revoke:true}:{scope:scope.fingerprint,attestation:"exclusive-pool-v1",exclusive:true});if(!q.ok)throw new Error(q.error);toast(revoke?"Capacity approval removed.":"Machine pool approved.","ok");C();await reload();}catch(e){setError(e.message);}finally{setBusy("");}
  };
  return i("section",{class:"card bd col gap12 erp-planning-setup",children:[
      i("div",{class:"setup-heading",children:[i("h3",{children:"Production setup"}),i("a",{class:"btn outline",href:"#/settings",children:"Machine settings"})]}),
      error&&i(V,{kind:"warn",children:error}),
      ready.error&&i(V,{kind:"warn",children:ready.error}),
      direct&&(ready.pendency||capacityActive)&&i("details",{class:"opening-review capacity-setup",open:!capacityActive&&!ready.opening,children:[
        i("summary",{children:capacityActive?"Production capacity · approved":ready.opening?"Production capacity · reconciled":"Production capacity"}),
        i("div",{class:"col gap8",children:[
          capacityActive&&i("div",{class:"small",children:`Approved by ${approval?.by||"planner"}. Use only cleared slots and net available stock.`}),
          scope&&i("details",{children:[i("summary",{class:"small",children:`${scope.unit} · ${scope.slots??""} available batches/day · ${(scope.machines||[]).length} machines`}),i("div",{class:"small muted",children:(scope.machines||[]).join(", ")})]}),
          !capacityActive&&i("div",{class:"small muted",children:!ready.pendency?"Upload today’s Pendency before confirming capacity.":"Confirm only supervisor-cleared slots and net stock. Reserve outside work in Machine settings."}),
          capacityActive?i(U,{kind:"ghost",disabled:!!busy,onClick:()=>saveCapacity(true),children:"Revoke capacity approval"}):ready.pendency&&scope&&i(U,{kind:"outline",disabled:!!busy,onClick:()=>saveCapacity(),children:"Confirm supervisor-cleared capacity"})
        ]})
      ]}),
      direct&&review&&!capacityActive&&i("details",{class:"opening-review",children:[
        i("summary",{children:"Job Card exceptions"}),
        review.error!==ready.error&&i("div",{class:"small muted",children:review.error||"Review imported ERP data."}),
        Number(review.sourceRows)>0&&i("div",{class:"quick-metrics",children:[["Rows",review.sourceRows],["Combined lots",review.combinedCount],["Missing refs",review.coverage?.missing],["Unmatched orders",review.coverage?.orphan],["Status conflicts",review.coverage?.conflicts]].map(([label,value])=>i("div",{children:[i("div",{class:"small muted",children:label}),i("strong",{children:P(value??0)})]},label))}),
        !!review.combined?.length&&i("div",{class:"small",children:(review.combined||[]).map(r=>r.orderId+" / "+r.lot+" / "+r.kg+" KG").join("; ")}),
        !!review.missingDetails?.length&&i("div",{class:"small muted",children:"Missing refs: "+(review.missingDetails||[]).map(x=>x.orderId+" / "+x.lot).join(", ")}),
        !!review.orphanDetails?.length&&i("div",{class:"small muted",children:"Unmatched orders: "+(review.orphanDetails||[]).join(", ")}),
        !!review.conflictDetails?.length&&i("div",{class:"small muted",children:"Status conflicts: "+(review.conflictDetails||[]).map(x=>x.orderId+" / "+x.lot).join(", ")})
      ]})
    ]});
}
function DirectProductionPanel({data,reload}) {
  const toast=u(),[busy,setBusy]=Z(""),[error,setError]=Z(""),[failed,setFailed]=Z({});
  const opening=data.openingImport;
  const ready=data.readiness||{}, files=data.directFiles||{}, manualStock=data.greigeFrom==="upload", direct=data.ordersFrom==="upload"||data.ordersFrom==null;
  const forecastReady=direct&&(ready.forecast??ready.pendency)&&!failed.pendency;
  const upload=async (kind,selected)=>{
    if(!selected?.[0]||busy)return;
    setBusy("pendency");setError("");
    try{const q=await zi("/api/nath/pendency/full-activate",selected[0]);if(!q.ok)throw new Error(q.error);setFailed({});toast("Order Pendency saved.","ok");C();await reload();}catch(e){setFailed({pendency:true});setError(e.message||"Import failed. Previous report retained.");}finally{setBusy("");}
  };
  const generate=async()=>{
    if(busy||!forecastReady)return;
    setBusy("planning");setError("");
    try{const q=await L("/api/nath/pendency/generate",{});if(!q.ok)throw new Error(q.error);C();if(q.draftOnly){toast("Draft generated.","warn");location.hash="#/machine/draft";}else{toast("Machine plan updated.","ok");location.hash="#/machine";}}catch(e){setError(e.message);}finally{setBusy("");}
  };
  const scope=data.capacityScope, capacityActive=ready.openingMode==="capacity";
  const status=(name,ok,description,action,label)=>i("section",{class:"direct-status-item direct-input-tile",children:[i("div",{class:"row gap8 wrap",children:[i("strong",{class:"grow",children:name}),i("span",{class:ok?"direct-ready":"direct-missing",children:label||(ok?"Current":name==="Open Job Cards"&&opening?.committed&&!opening?.synced?"Imported":"Update required")})]}),i("div",{class:"small muted direct-filename",children:description||"Not uploaded"}),action]},name);
  const accept=".html,.htm,.xls,.xlsx,.xlsm";
  const canRun=forecastReady&&ready.pendency&&ready.opening&&ready.stock&&!ready.error&&(capacityActive||opening?.synced);
  const canIssue=canRun&&ready.issueReady===true;
  const stockStatus=ready.stock?(ready.stockSynced?"Current":"Imported"):"Update required";
  const pendencyLabel=failed.pendency?"Import failed":ready.pendency?"Current":forecastReady?"Draft only":"Update required";
  const modeText=busy==="planning"?"Building machine plan…":canIssue?"Saved plan ready for issue.":canRun?"Ready to generate.":!forecastReady?"Upload a current Full Order Pendency.":!ready.pendency?"Report is from yesterday. Draft only.":!ready.stock?"Update stock for production.":ready.error&&(!opening?.committed||opening?.synced||capacityActive)?"Production review required. Draft available.":"ERP data will sync automatically.";
  
  return i("section",{class:"card full-pendency-quick direct-workspace",children:[
    i("div",{class:"hd",children:[i("h3",{class:"grow",children:"Planning inputs"}),i("a",{class:"btn ghost small",href:"#/settings",children:"Machine settings"})]}),
    i("div",{class:"bd col gap12",children:[
      i("div",{class:"direct-status-grid",children:[
        status("Order Pendency",direct&&ready.pendency&&!failed.pendency,direct?files.P?.report_date:"Upload to use ERP-file planning",i(Ii,{label:"Upload Pendency",accept,multiple:false,busy:busy==="pendency"?"Uploading…":busy?"Please wait…":"",onFiles:f=>upload("pendency",f)}),pendencyLabel),
        status(capacityActive?"Production capacity":"Open Job Cards",capacityActive?!ready.error:!!(opening?.synced&&ready.opening),capacityActive?`${scope?.slots??0} approved batches/day · Job Cards optional`:opening?.committed?`${opening.name} · ${P(opening.count)} rows` : "NathColor ERP Imports",capacityActive?null:i("a",{class:"btn outline",href:"/imports/job-cards-opening",target:"_top",children:"Open Job Card imports"}),capacityActive?(ready.error?"Closing required":"Approved"):undefined),
        status("Greige Stock",ready.stock&&!!ready.stockSynced,manualStock?files.G?.name:"NathColor · U-2 + U-3",i("div",{class:"col gap8 stock-actions",children:manualStock?[i("a",{class:"btn ghost",href:"#/stock",children:"Upload Greige Stock"})]:[i("a",{class:"btn ghost",href:"/imports/greige-stock-u2",target:"_top",children:"Update U-2 stock"}),i("a",{class:"btn ghost",href:"/imports/greige-stock-u3",target:"_top",children:"Update U-3 stock"})]}),stockStatus)
      ]}),
      i("div",{class:"direct-actionbar",children:[i(U,{kind:"primary",icon:"repeat",disabled:!!busy||!forecastReady,onClick:generate,children:busy==="planning"?"Generating…":"Generate / Re-plan"}),i("div",{role:"status",class:"planning-mode small",children:modeText})]}),
      !busy&&forecastReady&&ready.pendency&&ready.stock&&!canRun&&ready.error&&i("div",{class:"small muted planning-blocker",children:[ready.nextAction?.message||ready.error,ready.nextAction?.kind==="closing"?i("a",{href:"#/closings",children:" Complete closing"}):!capacityActive&&i("a",{href:"#/settings/erp",children:" Review production setup"})]}),
      error&&i(V,{kind:"warn",children:error}),

    ]})
  ]});
}
'''+s[b:]

# Unified daily planning: both source modes use the same upload and planning action.
s=s.replace('      pl && x.ordersFrom !== "upload" && i(FullPendencyQuick,{mode:x.ordersFrom, reload:r}),\n      pl && x.ordersFrom === "upload" && i(DirectProductionPanel,{data:x,reload:r}),','      pl && i(DirectProductionPanel,{data:x,reload:r}),')

s=s.replace('      x.ordersFrom !== "upload" && i("div", {\n        class: "grid g2",\n        children: [\n          i("div", {\n            class: "card",\n            children: [\n              i("div", { class: "hd", children: [i("h3", { class: "grow", children: "Orders and job cards" })','      x.ordersFrom !== "upload" && i("details", {\n        class: "card nath-advanced legacy-source-details",\n        children: [\n          i("summary",{class:"hd",children:"Legacy NathColor data"}),\n          i("div", {\n            class: "card",\n            children: [\n              i("div", { class: "hd", children: [i("h3", { class: "grow", children: "Orders and job cards" })')

# Drop retired two-stage preview/activate widget from the generated bundle.
a=s.index('function FullPendencyQuick('); b=s.index('function DraftMachinePage(',a); s=s[:a]+s[b:]

s=s.replace('                              onClick: () => t(),\n                              disabled: !!v || (o.nath?.ordersFrom === "upload" && !!o.nath?.readiness && (!o.nath.readiness.pendency || !o.nath.readiness.opening || !o.nath.readiness.stock || !!o.nath.readiness.error)) || (!d.P && !(o.nath && o.nath.ordersFrom !== "upload")),\n                              children: "Re-plan",','                              onClick: () => o.nath?.ordersFrom === "upload" ? ci("/nath") : t(),\n                              disabled: !!v || (!o.nath && !d.P),\n                              children: o.nath?.ordersFrom === "upload" ? "Open planning" : "Re-plan",')

s=s.replace('o.nath && o.nath.ordersFrom !== "upload" ? i(NathStep, { home: o, user: p, busy: v, setBusy: c, reload: n, toast: a }) : (o.nath ? i("a", {class:"btn ghost",href:"#/nath",children:"Update planning data"}) : i(','(o.nath ? i("a", {class:"btn ghost",href:"#/nath",children:"Update planning data"}) : i(')

s=s.replace('children: o.nath && o.nath.ordersFrom !== "upload" ? "No plan yet - Re-plan takes the orders from NathColor and plans." : "No plan yet - import the files first.",','children: "No saved production plan yet.",')

s=s.replace('  yr = {\n    planner: "today",','  yr = {\n    planner: "nath",')

# Consistent Today dashboard: approved capacity is not an imported Job Card report.
s=s.replace('    if (!b.jcLoaded)\n      g.push([\n        "warn",\n        "Open jobcard report not imported - open lots are not in the plan",','    if (!b.jcLoaded && !(o.nath?.ordersFrom === "upload" && ["capacity","tracker"].includes(b.openingMode)))\n      g.push([\n        "warn",\n        "Open jobcard report not imported - open lots are not in the plan",',1)
s=s.replace('children: "Open jobcards: not imported",','children: o.nath?.readiness?.openingMode === "capacity" ? "Production capacity: supervisor approved" : o.nath?.readiness?.openingMode === "tracker" ? "Production load: tracker reconciled" : "Open Job Cards: not synchronized",',1)
s=s.replace('                          d.J\n                            ? i(','                          d.J && !["capacity","tracker"].includes(o.nath?.readiness?.openingMode)\n                            ? i(',1)
s=s.replace('                            disabled: !l,\n                            children: "Open issue",','                            disabled: !l || (o.nath?.ordersFrom === "upload" && !o.nath.readiness?.issueReady),\n                            children: "Open issue",',1)
s=s.replace('  if (o.planError) g.push(["crit", o.planError, null]);','  if (o.planError) g.push(["crit", o.planError, null]);\n  if (o.nath?.ordersFrom === "upload" && o.nath.readiness?.error) g.push(["warn", o.nath.readiness.error, "#/nath"]);',1)
s=s.replace('      "Open lots (jobcards)",\n      `${P(p.openLines)} lines, ${R(p.openKg)} kg` +','      ["capacity","tracker"].includes(a.openingMode) ? "Existing production" : "Open lots (jobcards)",\n      ["capacity","tracker"].includes(a.openingMode) ? "Managed by " + (a.openingMode === "capacity" ? "approved capacity and tracker" : "verified tracker") : `${P(p.openLines)} lines, ${R(p.openKg)} kg` +',1)
s=s.replace('["Jobcard report", a.jcNote],','["Planning source", a.openingMode === "capacity" ? "Full Pendency · approved free capacity" : a.openingMode === "tracker" ? "Full Pendency · verified tracker" : a.jcNote],',1)

# Planning screen retry instead of a permanent loading spinner on failed API.
a=s.index('function NathPage({ user: p }) {'); b=s.index('function NathStock(',a)
page=s[a:b]
page=page.replace('{ data: o, reload: r } = B("/api/nath", [], { live: !1 })','{ data: o, reload: r, error: loadError } = B("/api/nath", [], { live: !1 })',1)
page=page.replace('if (!o) return i(T, {});','if (!o) return loadError ? i("section",{class:"card bd col gap8",children:[i(V,{kind:"warn",children:loadError}),i(U,{onClick:r,children:"Retry loading planning data"})]}) : i(T, {});',1)
# Group the three rarely-used existing sections in one collapsed panel.
start=page.index('      i("details", {\n        class: "card nath-advanced",\n        children: [\n          i("summary", { class: "hd", children: i("h3", { children: "ERP import history" }) }),')
end=page.rindex('    ],\n  });\n}')
page=page[:start]+'      i("details", {class:"card nath-advanced planning-advanced-group",children:[i("summary",{class:"hd",children:i("h3",{children:"Advanced settings & import history"})}),i("div",{class:"bd col gap8",children:[\n'+page[start:end]+'      ]})]}),\n'+page[end:]
# The daily route returns just the inputs/action. Legacy tools are kept in Settings.
page=page.replace('function NathPage({ user: p }) {','function NathPage({ user: p, settingsOnly=false }) {',1)
page=page.replace('  return i("div", {\n    class: "col gap16",','  if(pl&&!settingsOnly)return i(DirectProductionPanel,{data:x,reload:r});\n  return i("div", {\n    class: "col gap16",',1)
page=page.replace('      pl && i(DirectProductionPanel,{data:x,reload:r}),','      settingsOnly&&pl&&i(PlanningSetupPanel,{data:x,reload:r}),',1)
s=s[:a]+page+s[b:]
s=s.replace('function Jr({ user: p }) {', 'function Jr(props) {\n  if(window.__NATH&&props.user.role==="planner"){\n    if(props.route?.args?.[0]==="erp")return i(NathPage,{user:props.user,settingsOnly:true});\n    return i("div",{class:"col gap12",children:[i("div",{class:"row wrap gap8",children:i("a",{class:"btn outline",href:"#/settings/erp",children:"ERP planning setup"})}),i(MachineSettingsPage,props)]});\n  }\n  return i(MachineSettingsPage,props);\n}\nfunction MachineSettingsPage({ user: p }) {',1)

# Dedicated read-only machine draft; never masquerades as a saved plan.
s=s.replace('function Sa({ user: p, route: a }) {', 'function Sa(props) {\n  return window.__NATH && props.user.role === "planner" && props.route.args[0] === "draft" ? i(DraftMachinePage,{}) : i(SavedMachinePage,props);\n}\nfunction SavedMachinePage({ user: p, route: a }) {',1)
s=s.replace('  let f = r.day;\n  if (!f)', '  if (r.noSavedPlan && window.__NATH && p.role === "planner") return i(DraftMachinePage,{});\n  let f = r.day;\n  if (!f)',1)

rep('''new Date(r.started).toLocaleString()''',
    '''new Date(r.started).toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })''')
rep('''new Date(
                                        h.last_login * 1000,
                                      ).toLocaleString()''',
    '''new Date(
                                        h.last_login * 1000,
                                      ).toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })''')
rep('''new Date(
                                    g.at * 1000,
                                  ).toLocaleString()''',
    '''new Date(
                                    g.at * 1000,
                                  ).toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })''')

with open(p, "w", encoding="utf-8", newline="\n") as source:
    source.write(s)
print("p9 ok")
