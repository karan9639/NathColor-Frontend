// p22: Rules page (Rule Maker) - server-checked rules, revisions, read-only preview, search / filter, archive.
// Replaces the 1.5.2 rule editor (Ur) and rules page (Xr). The rule maker (Do) and the examples (ia) stay.
function Ur({ rule: p, onDone: a }) {
  let o = u(),
    [r, n] = Z(p ? p.text : ""),
    [v, c] = Z(p ? p.note : ""),
    [d, h] = Z(!1),
    [l, f] = Z(!1),
    [t, g] = Z(!1),
    [pv, setPv] = Z(null),
    editor = Ki(null),
    m = jo(r),
    ready = !!(r.trim() && m && m.ok && !m.stale),
    b = async () => {
      f(!0);
      let w = await L("/api/rules/save", { id: p ? p.id : null, rev: p ? p.rev : null, text: r, on: p ? p.on : !0, note: v });
      if ((f(!1), !w.ok)) {
        o(w.error, "err");
        if (w.status === 409 || w.status === 404) C(), a && a();
        return;
      }
      o(`Rule ${p ? "saved" : "added"}${w.replanned ? " - plan refreshed" : w.error ? " - " + w.error : ""}`, w.error ? "err" : "ok");
      if (!p) n("");
      c(""), setPv(null), a && a(), C();
    },
    look = async () => {
      f(!0);
      let w = await L("/api/rules/preview", { op: "save", id: p ? p.id : null, on: p ? p.on : true, text: r });
      if ((f(!1), !w.ok)) return o(w.error, "err");
      setPv({ ...w, text: r, title: p ? `rule ${p.no} as changed` : "the new rule" });
    };
  s(() => { if (p && editor.current) editor.current.focus(); }, [p]);
  return i("div", {
    class: "card pad mb12 rule-editor",
    children: [
      i("div", {
        class: "row wrap gap12",
        children: [
          i("b", { children: p ? `Change rule ${p.no}` : "New rule" }),
          i("div", { class: "grow" }),
          i(U, { size: "sm", kind: "ghost", icon: "edit", onClick: () => h((w) => !w), children: d ? "Hide the rule maker" : "Rule maker (pick from lists)" }),
        ],
      }),
      d && i(Do, { onUse: (w) => { n(w), h(!1); } }),
      i("textarea", {
        class: "input rule-box mt8",
        ref: editor,
        rows: "2",
        value: r,
        "aria-label": "Rule in plain words",
        placeholder: "Type a rule in plain words, e.g.  Lycra max 150 kg in one batch",
        onInput: (w) => n(w.target.value),
        onKeyDown: (w) => {
          if (w.key === "Enter" && !w.shiftKey && ready && !l) w.preventDefault(), b();
        },
      }),
      i("div", {
        class: `rule-read ${!m ? "" : m.ok ? "ok" : "bad"}`,
        role: "status",
        children: !r.trim()
          ? i("span", { class: "muted", children: "Understood as: -" })
          : !m || m.stale
            ? i("span", { class: "muted", children: "Reading..." })
            : m.ok
              ? i(X, { children: [i(F, { n: "check" }), i("span", { children: [i("span", { class: "muted", children: "Understood as: " }), i("b", { children: m.canon })] })] })
              : i(X, { children: [i(F, { n: "alert" }), i("span", { children: m.msg })] }),
      }),
      m && m.ok && !m.stale && m.warn && m.warn.length > 0 &&
        i("ul", { class: "rule-warn", children: m.warn.map((w, k) => i("li", { children: [i(F, { n: "alert" }), " ", w] }, k)) }),
      i("div", {
        class: "row wrap gap12 mt8",
        children: [
          i("input", { class: "input", style: { maxWidth: "320px" }, value: v, "aria-label": "Note", placeholder: "Note (optional) - why this rule", onInput: (w) => c(w.target.value) }),
          i("div", { class: "grow" }),
          p && i(U, { kind: "ghost", onClick: () => a && a(), children: "Cancel" }),
          i(U, { icon: "search", onClick: look, disabled: l || !ready, title: "What this rule does to today's plan - nothing is saved", children: "Preview" }),
          i(U, { kind: "primary", icon: p ? "check" : "plus", onClick: b, disabled: l || !ready, children: p ? "Save" : "Add rule" }),
        ],
      }),
      pv && i(Rpv, { pv, stale: pv.text !== r, onClose: () => setPv(null) }),
      !p &&
        i("div", {
          class: "mt12",
          children: [
            i("div", { class: "small muted mb4", children: "Examples (not your factory's rules - check every word before you save) - click one to start from it:" }),
            i("div", {
              class: "chips wrapchips",
              children: [
                (t ? ia : ia.slice(0, 6)).map((w) => i("button", { type: "button", class: "chip", onClick: () => n(w), children: w }, w)),
                !t && i("button", { type: "button", class: "chip more", onClick: () => g(!0), children: ["More examples (", ia.length - 6, ")"] }),
              ],
            }),
          ],
        }),
    ],
  });
}
// the lines two rules disagree on (they stay unplanned until one rule is changed)
function Rcf({ list: p }) {
  let [a, o] = Z(!1);
  return i(V, {
    kind: "warn",
    children: [
      i("div", {
        children: [
          i("b", { children: [P(p.length), " order line", p.length === 1 ? " is" : "s are", " held - two rules say different things."] }),
          " Change one of the rules; the line is not planned until then. ",
          i("button", { type: "button", class: "linkbtn", "aria-expanded": a, onClick: () => o((r) => !r), children: a ? "Hide the lines" : "Show the lines" }),
        ],
      }),
      a &&
        i("div", {
          class: "tablewrap mt8",
          children: i("table", {
            class: "t small",
            children: [
              i("thead", { children: i("tr", { children: ["Order", "Order ID", "Fabric", "Colour", "Rules", "Why"].map((r) => i("th", { children: r }, r)) }) }),
              i("tbody", {
                children: p.slice(0, 100).map((r, k) =>
                  i("tr", { children: [i("td", { children: r.order }), i("td", { children: r.oid }), i("td", { children: r.fabric }), i("td", { children: r.colour }), i("td", { class: "nowrap", children: (r.rules || []).join(", ") }), i("td", { children: r.msg })] }, k)),
              }),
            ],
          }),
        }),
    ],
  });
}
// a read-only preview: the plan now and with the change (the server plans both; nothing is saved)
function Rpv({ pv: p, stale: a, onClose: o }) {
  let b = p.before, w = p.after, dl = p.delta || {}, ln = p.lines || { changed: 0, sample: [] },
    row = (label, k, unit, up) => {
      let x = dl[k] || 0;
      return i("tr", {
        children: [
          i("td", { children: label }),
          i("td", { class: "n", children: P(b[k]) + unit }),
          i("td", { class: "n bold", children: P(w[k]) + unit }),
          i("td", { class: "n " + (x === 0 ? "muted" : (x > 0) === up ? "good-text" : "crit-text"), children: x === 0 ? "same" : (x > 0 ? "+" : "") + P(x, 1) + unit }),
        ],
      }, k);
    },
    none = ln.changed === 0 && (p.machines || []).length === 0 && Object.values(dl).every((x) => !x);
  return i("div", {
    class: "card pad mt12 rule-pv",
    role: "region",
    "aria-label": "Rule preview",
    children: [
      i("div", {
        class: "row wrap gap12",
        children: [
          i("b", { children: p.title ? `Preview of ${p.title}` : "Rule preview" }),
          i(M, { kind: "", children: p.mode === "draft" ? "Draft forecast" : "Production plan simulation" }),
          a && i(M, { kind: "warn", children: "Rule changed. Run preview again." }),
          i("div", { class: "grow" }),
          i(U, { size: "sm", kind: "ghost", icon: "x", "aria-label": "Close the preview", onClick: o }),
        ],
      }),
      p.read && p.read.canon && i("div", { class: "small mt8", children: [i("span", { class: "muted", children: "Understood as: " }), i("b", { children: p.read.canon })] }),
      p.read && p.read.warn && p.read.warn.length > 0 && i("ul", { class: "rule-warn", children: p.read.warn.map((x, k) => i("li", { children: [i(F, { n: "alert" }), " ", x] }, k)) }),
      none
        ? i("div", { class: "mt8", children: "No change to the plan of today's order lines." })
        : i(X, {
            children: [
              i("div", {
                class: "tablewrap mt8",
                children: i("table", {
                  class: "t pv-t",
                  children: [
                    i("thead", { children: i("tr", { children: [i("th", {}), i("th", { class: "n", children: "Now" }), i("th", { class: "n", children: "With the change" }), i("th", { class: "n", children: "Difference" })] }) }),
                    i("tbody", {
                      children: [
                        row("Lots on machines", "lots", "", !0),
                        row("Kg on machines", "kg", " kg", !0),
                        row("Lots with no machine / day", "unscheduledLots", "", !1),
                        row("Order lines not planned", "notPlanned", "", !1),
                        row("- of them held by a rule", "ruleHeld", "", !1),
                        row("- held by a rule conflict", "conflicts", "", !1),
                        row("Last day of the plan", "lastDay", "", !1),
                      ],
                    }),
                  ],
                }),
              }),
              (p.machines || []).length > 0 && i("div", { class: "small mt8", children: ["Lots per machine (now -> with the change): ", p.machines.map((x) => x.mc + " " + x.before + " -> " + x.after).join(" | ")] }),
              ln.changed > 0 &&
                i("div", {
                  class: "mt8",
                  children: [
                    i("div", {
                      class: "small",
                      children: [i("b", { children: P(ln.changed) }), " order line", ln.changed === 1 ? "" : "s", " change: ", P(ln.toHeld), " no longer planned, ", P(ln.toPlanned), " newly planned, ", P(ln.moved), " other (day, lot or reason)",
                        ln.sample.length < ln.changed ? ` - the first ${ln.sample.length}:` : ":"],
                    }),
                    i("div", {
                      class: "tablewrap mt4 pv-lines",
                      children: i("table", {
                        class: "t small",
                        children: [
                          i("thead", { children: i("tr", { children: ["Order", "Order ID", "Fabric", "Colour", "Kg", "Now", "With the change"].map((x) => i("th", { class: x === "Kg" ? "n" : "", children: x }, x)) }) }),
                          i("tbody", {
                            children: ln.sample.map((x, k) =>
                              i("tr", { children: [i("td", { children: x.order }), i("td", { children: x.orderId }), i("td", { children: x.fabric }), i("td", { children: x.colour }), i("td", { class: "n", children: P(x.kg, 1) }), i("td", { children: x.before }), i("td", { class: "bold", children: x.after })] }, k)),
                          }),
                        ],
                      }),
                    }),
                  ],
                }),
            ],
          }),
      i("div", { class: "small muted mt8", children: ["The same order lines, machines and holds planned twice (", P(p.ms), " ms) - only the rules differ. Save or switch the rule to use it."] }),
    ],
  });
}
function Xr({ user: p }) {
  let a = u(),
    o = vi(),
    { data: r } = B("/api/rules"),
    [n, v] = Z(null),
    [c, d] = Z(!1),
    [q, setQ] = Z(""),
    [flt, setFlt] = Z("all"),
    [pv, setPv] = Z(null),
    [arcOpen, setArcOpen] = Z(!1);
  if (!r) return i(T, {});
  let { rules: h = [], canEdit: l, archived: arc = [], conflicts: cf = [], rulesRev: rv = "", planRulesRev: prv = "" } = r,
    f = async (url, body, msg) => {
      d(!0);
      let e = await L(url, body);
      if ((d(!1), !e.ok)) {
        a(e.error, "err");
        if (e.status === 409 || e.status === 404) C();
        return null;
      }
      let k = typeof msg === "function" ? msg(e) : msg;
      if (k) a(k + (e.replanned ? " - plan refreshed" : e.error ? " - " + e.error : ""), e.error ? "err" : "ok");
      return C(), e;
    },
    look = async (b, op, what) => {
      d(!0);
      let e = await L("/api/rules/preview", { op, id: b.id });
      if ((d(!1), !e.ok)) return a(e.error, "err");
      setPv({ ...e, title: `rule ${b.no} - ${what}` });
    },
    arch = async (b) => {
      if (!(await o({ title: `Archive rule ${b.no}?`, text: b.text + " - the plan stops using it. It stays under Archived rules and can be restored.", danger: !0, yes: "Archive" }))) return;
      setPv(null), f("/api/rules/archive", { id: b.id, rev: b.rev }, `Rule ${b.no} archived`);
    },
    purge = async (b) => {
      if (!(await o({ title: "Delete this archived rule for good?", text: b.text + " - it cannot be restored after this.", danger: !0, yes: "Delete for good" }))) return;
      f("/api/rules/purge", { id: b.id, rev: b.rev }, "Archived rule deleted");
    },
    hasWarn = (b) => b.ok && b.warn && b.warn.length > 0,
    nOn = h.filter((b) => b.on && b.ok).length,
    nOff = h.filter((b) => !b.on).length,
    nBad = h.filter((b) => !b.ok).length,
    nWarn = h.filter(hasWarn).length,
    nWait = h.filter((b) => b.on && b.ok && !b.inPlan).length,
    qq = q.trim().toUpperCase(),
    shown = h.filter(
      (b) =>
        (flt === "all" || (flt === "on" && b.on && b.ok) || (flt === "off" && !b.on) || (flt === "bad" && !b.ok) || (flt === "warn" && hasWarn(b))) &&
        (!qq || [b.text, b.canon, b.note, b.msg, "RULE " + b.no].some((x) => String(x || "").toUpperCase().includes(qq))),
    ),
    chip = (k, label, nn) => i("button", { type: "button", class: "chip" + (flt === k ? " on" : ""), "aria-pressed": flt === k, onClick: () => setFlt(k), children: [label, " ", i("b", { children: nn })] }, k);
  return i("div", {
    class: "rules-page",
    children: [
      i("div", {
        class: "toolbar",
        children: [
          i("div", {
            class: "small ink2",
            style: { maxWidth: "820px" },
            children: [
              "Choose which orders a rule applies to and what the planner should do. Review the interpretation and preview the effect before saving. Active rules apply automatically during Generate / Re-plan.",
            ],
          }),
          i("div", { class: "grow" }),
          l && nBad > 0 &&
            i(U, {
              size: "sm",
              icon: "refresh",
              disabled: c,
              onClick: () => f("/api/rules/recheck", {}, (e) => `Rules read again: ${e.understood} now understood (saved OFF - preview and switch on)` + (e.bad ? `, ${e.bad} still not understood` : "")),
              title: "Read the not-understood rules again with the words of today's data",
              children: "Read again",
            }),
        ],
      }),
      l ? (n ? i(Ur, { rule: n, onDone: () => v(null) }, "e" + n.id + "." + n.rev) : i(Ur, {}, "new")) : i(V, { kind: "info", children: "Only a planner can change the rules." }),
      nBad > 0 && i(V, { kind: "warn", children: [nBad, " rule", nBad > 1 ? "s are" : " is", " not understood and not used - change the words (write the field before the word: fabric ..., customer ..., colour ...) or archive it."] }),
      nWait > 0 && prv !== rv && i(V, { kind: "info", children: [nWait, " rule", nWait > 1 ? "s were" : " was", " changed after the last plan - Generate / Re-plan to use ", nWait > 1 ? "them." : "it."] }),
      cf.length > 0 && i(Rcf, { list: cf }),
      pv && i(Rpv, { pv, onClose: () => setPv(null) }),
      h.length > 0 &&
        i("div", {
          class: "row wrap gap12 mt12 rules-filter",
          children: [
            i("input", { class: "input", type: "search", style: { maxWidth: "280px" }, value: q, "aria-label": "Search rules", placeholder: "Search rules (word, fabric, rule no.)", onInput: (e) => setQ(e.target.value) }),
            i("div", { class: "chips", role: "group", "aria-label": "Show rules", children: [chip("all", "All", h.length), chip("on", "In use", nOn), chip("off", "Off", nOff), chip("bad", "Not understood", nBad), chip("warn", "With warnings", nWarn)] }),
          ],
        }),
      i("div", {
        class: "card mt12",
        children:
          h.length === 0
            ? i(S, { icon: "rules", title: "No rules yet", children: l ? "Type your first rule above, or start from an example. Examples are not your factory's rules - check every word before you save." : "The planner makes the rules." })
            : shown.length === 0
              ? i(S, { icon: "search", title: "No rule matches", children: "Change the search or the filter." })
              : i("div", {
                  class: "tablewrap",
                  children: i("table", {
                    class: "t rules-t",
                    children: [
                      i("thead", { children: i("tr", { children: [i("th", { children: "No." }), i("th", { children: "On" }), i("th", { children: "Rule" }), i("th", { children: "Last plan" }), l && i("th", { children: i("span", { class: "sr-only", children: "Actions" }) })] }) }),
                      i("tbody", {
                        children: shown.map((b) => {
                          let w = h.indexOf(b);
                          return i("tr", {
                            class: !b.ok ? "row-flag" : !b.on ? "row-off" : "",
                            children: [
                              i("td", { class: "n bold", children: b.no }),
                              i("td", {
                                class: "rsw",
                                children: i("label", {
                                  class: "switch",
                                  title: !b.ok ? "Not understood - change the words first" : b.on ? "On - click to switch off" : "Off - click to switch on",
                                  children: [
                                    i("input", {
                                      type: "checkbox",
                                      checked: b.on,
                                      "aria-label": `Rule ${b.no} on`,
                                      disabled: !l || c || (!b.on && !b.ok),
                                      onChange: (e) => f("/api/rules/toggle", { id: b.id, rev: b.rev, on: e.target.checked }, e.target.checked ? `Rule ${b.no} on` : `Rule ${b.no} off`),
                                    }),
                                    i("span", {}),
                                  ],
                                }),
                              }),
                              i("td", {
                                class: "rtext",
                                children: [
                                  i("div", { class: "small ink2", children: b.text }),
                                  b.ok ? i("div", { class: "bold rule-canon", children: b.canon }) : i("div", { class: "small crit-text", children: [i(F, { n: "alert" }), " Not understood: ", b.msg] }),
                                  hasWarn(b) && i("ul", { class: "rule-warn", children: b.warn.map((x, k) => i("li", { children: [i(F, { n: "alert" }), " ", x] }, k)) }),
                                  b.note && i("div", { class: "small muted", children: b.note }),
                                  b.by && i("div", { class: "small muted", children: ["Revision ", b.rev, " - ", b.by] }),
                                ],
                              }),
                              i("td", {
                                class: "nowrap small rstat",
                                children: !b.ok
                                  ? i(M, { kind: "crit", children: "not used" })
                                  : !b.on
                                    ? i(M, { children: "off" })
                                    : b.stat
                                      ? i("span", { children: [i("b", { children: P(b.stat.lines) }), " line", b.stat.lines === 1 ? "" : "s", ", ", i("b", { children: P(b.stat.lots) }), " lot", b.stat.lots === 1 ? "" : "s"] })
                                      : i("span", { class: "muted", children: "next plan" }),
                              }),
                              l &&
                                i("td", {
                                  class: "nowrap racts",
                                  children: [
                                    i(U, {
                                      size: "sm",
                                      kind: "ghost",
                                      icon: "search",
                                      title: b.on ? "Preview: what switching it off would change" : "Preview: what switching it on would change",
                                      "aria-label": `Preview rule ${b.no}`,
                                      disabled: c || !b.ok,
                                      onClick: () => look(b, b.on ? "off" : "on", b.on ? "switch off" : "switch on"),
                                    }),
                                    i(U, {
                                      size: "sm",
                                      kind: "ghost",
                                      icon: "edit",
                                      title: "Change",
                                      "aria-label": `Change rule ${b.no}`,
                                      onClick: () => v(b),
                                    }),
                                    i(U, { size: "sm", kind: "ghost", icon: "up", title: "Move up", "aria-label": `Move rule ${b.no} up`, disabled: w === 0 || c || !!qq || flt !== "all", onClick: () => f("/api/rules/move", { id: b.id, dir: -1, rulesRev: rv }, `Rule moved to no. ${b.no - 1}`) }),
                                    i(U, { size: "sm", kind: "ghost", icon: "down", title: "Move down", "aria-label": `Move rule ${b.no} down`, disabled: w === h.length - 1 || c || !!qq || flt !== "all", onClick: () => f("/api/rules/move", { id: b.id, dir: 1, rulesRev: rv }, `Rule moved to no. ${b.no + 1}`) }),
                                    i(U, { size: "sm", kind: "ghost", icon: "box", title: "Archive - the plan stops using it; it can be restored", "aria-label": `Archive rule ${b.no}`, disabled: c, onClick: () => arch(b) }),
                                  ],
                                }),
                            ],
                          }, b.id);
                        }),
                      }),
                    ],
                  }),
                }),
      }),
      arc.length > 0 &&
        i("div", {
          class: "card pad mt12",
          children: [
            i("button", { type: "button", class: "linkbtn bold", "aria-expanded": arcOpen, onClick: () => setArcOpen((x) => !x), children: [arcOpen ? "Hide" : "Show", " archived rules (", arc.length, ")"] }),
            arcOpen &&
              i("div", {
                class: "tablewrap mt8",
                children: i("table", {
                  class: "t rules-t",
                  children: i("tbody", {
                    children: arc.map((b) =>
                      i("tr", {
                        class: "row-off",
                        children: [
                          i("td", { class: "rtext", children: [i("div", { class: "small ink2", children: b.text }), b.canon && i("div", { class: "small rule-canon", children: b.canon }), i("div", { class: "small muted", children: ["Archived by ", b.by || "-"] })] }),
                          l &&
                            i("td", {
                              class: "nowrap racts",
                              children: [
                                i(U, { size: "sm", icon: "undo", disabled: c, onClick: () => f("/api/rules/restore", { id: b.id, rev: b.rev }, "Rule restored - it is OFF: preview it, then switch it on"), children: "Restore" }),
                                i(U, { size: "sm", kind: "ghost", icon: "trash", title: "Delete for good", "aria-label": "Delete for good", disabled: c, onClick: () => purge(b) }),
                              ],
                            }),
                        ],
                      }, b.id)),
                  }),
                }),
              }),
          ],
        }),
      h.length > 0 &&
        i("div", {
          class: "small muted mt12",
          children: `Rule numbers show in the plan: "Not planned (rule 3)", "Waiting for min 50 kg (rule 2)", "Own lot (rule 5)", "No machine allowed (rule 1 ...)", "Rule conflict: ...". Two rules on the same lines: the stricter one counts (the smallest max kg; only machines every rule allows). Rules revision ${rv || "-"}${prv && prv !== rv ? " (the last plan used " + prv + ")" : ""}.`,
        }),
    ],
  });
}

