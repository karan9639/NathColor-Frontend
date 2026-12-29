import { ProductionResults } from "./production-results.jsx";
import { MachineHold, HeldBatches } from './machine-hold.jsx';
import { ExpandableDetails } from '../components/ui/expandable-details.jsx';
import { todayISO, nowLocalDateTime } from '../utils/plant-date.js';
import { pendencyUploadBody } from '../utils/pendency-upload-body.js';
import { uploadExpired, withFile } from '../services/http/large-upload.js';
import { useWorkspaceQuery } from '../hooks/use-workspace-query.js';
import { machineStatusMetrics } from '../utils/machine-status.js';
import { plannerRequest, plainMessage, readPlannerResponse } from "../services/http/http-errors.js";
import { JobworkMaterial } from './jobwork-material.jsx';
import { MarketCorrections } from './market-corrections.jsx';
import { ClosingReview } from './closing-review.jsx';
import { ConfirmDialog } from './confirm-dialog.jsx';
import { toast as appToast } from 'sonner';
// Maintained source: edit this file directly. jki-dyeing-src only documents how it was first ported and never writes here.
// React 18 owns rendering, hooks and component lifecycle. No Preact renderer or iframe.
import { lazy, isLoadError } from "../utils/lazy-page.js";
import { Component, Suspense, createElement, cloneElement, isValidElement, Fragment, createContext, useContext, useState, useEffect, useMemo, useRef, useCallback, useLayoutEffect } from 'react';
import { plannerDestination, plannerHref, PLANNER_BASE } from './navigation.js';
import { compactStockMessage, issueStatus, uniqueMessages } from '../utils/planner-ui-status.js';
import { liveStatus, watchLive, watchChanges } from '../services/live-connection.js';
// Load specialized forms only when their screen needs them.
// One part that fails never takes the page around it down.
class PartBoundary extends Component {
  constructor(props) { super(props); this.state = {failed:false}; }
  static getDerivedStateFromError(error) { return {failed:true,stale:isLoadError(error)}; }
  componentDidCatch(error) { console.error('[planner]', this.props.name, error); }
  render() { return this.state.failed ? i("p",{class:"small noprint mb12",role:"alert",children:[this.props.name+" could not be shown. ",i("button",{type:"button",class:"btn small",onClick:()=>this.state.stale?globalThis.location.reload():this.setState({failed:false}),children:"Try again"})]}) : this.props.children; }
}
const LiveBoard = lazy(() => import("./live-board.jsx").then(module => ({default:module.LiveBoard})));
const LotMakingCard = lazy(() => import("./lot-making-card.jsx"));
const ClosingBatch = lazy(() => import("./closing-editor.jsx"));
const FinishingReport = lazy(() => import("./finishing-report.jsx"));
const HistoryPreview = lazy(() => import("./excel-history.jsx").then(module => ({default:module.HistoryPreview})));
const MergedHistory = lazy(() => import("./excel-history.jsx").then(module => ({default:module.MergedHistory})));
const Reconciliation = lazy(() => import("./excel-history.jsx").then(module => ({default:module.Reconciliation})));
const RuleEditor = lazy(() => import("./rule-editor.jsx").then(module => ({default:module.RuleEditor})));
const ClubPolicies = lazy(() => import("./club-policies.jsx").then(module => ({default:module.ClubPolicies})));
const ClassificationPage = lazy(() => import("./classification-page.jsx").then(module => ({default:module.ClassificationPage})));
const PlannerWorkbook = lazy(() => import("./planner-workbook.jsx"));
const IssuePlan = lazy(() => import("./issue-plan.jsx"));
const MachineExceptions = lazy(() => import("./machine-exceptions.jsx"));
const PlanCalendar = lazy(() => import("./plan-calendar.jsx").then(module => ({default:module.PlanCalendar})));
const PrePlanPage = lazy(() => import("./preplan-page.jsx").then(module => ({default:module.PrePlanPage})));
const QualityPage = lazy(() => import("./quality-page.jsx").then(module => ({default:module.QualityPage})));
const BackerRequirementEvidence = lazy(() => import("./policy-controls.js").then(module => ({default:module.BackerRequirementEvidence})));
const MachineProfiles = lazy(() => import("./policy-controls.js").then(module => ({default:module.MachineProfiles})));
const PlanningPolicyControls = lazy(() => import("./policy-controls.js").then(module => ({default:module.PlanningPolicyControls})));
const SchedulingPolicyControls = lazy(() => import("./policy-controls.js").then(module => ({default:module.SchedulingPolicyControls})));
const EvidencePolicyControls = lazy(() => import("./policy-controls.js").then(module => ({default:module.EvidencePolicyControls})));
const U2WeightEvidence = lazy(() => import("./policy-controls.js").then(module => ({default:module.U2WeightEvidence})));
const MesPage = lazy(() => import("./mes-page.js").then(module => ({default:module.MesPage})));

const Z=useState, s=useEffect, Ki=useRef, si=useMemo, Ua=useCallback, Rp=createContext, Lp=useContext, X=Fragment;
import {useOwners} from '@/components/merch/scope';
import ShadeRecords from './shade-records.jsx';
import {RequestDialog,exportRequests,downloadRequestTemplate} from '@/components/merch/request-dialog';
function scopedPath(path,owners){
  if(!path||path.includes('owners=')||!/^\/api\/(plan\/|preplan|tracker|requests|issue|holds|dashboard|production\/search|live|stages|redye|finishing|export\/)/.test(path))return path;
  return path+(path.includes('?')?'&':'?')+'owners='+encodeURIComponent(owners);
}
const PlannerRoute=createContext({page:'',args:[],q:new URLSearchParams()});
let nathSession=null, plannerRoot=null, navigatePlanner=()=>{}, navigateHost=()=>{};
const attrMap={class:'className',for:'htmlFor',tabindex:'tabIndex',autofocus:'autoFocus',readonly:'readOnly',colspan:'colSpan',rowspan:'rowSpan',maxlength:'maxLength',autocomplete:'autoComplete','stroke-width':'strokeWidth','stroke-linecap':'strokeLinecap','stroke-linejoin':'strokeLinejoin','stroke-dasharray':'strokeDasharray','stroke-dashoffset':'strokeDashoffset','fill-rule':'fillRule','clip-rule':'clipRule','clip-path':'clipPath','text-anchor':'textAnchor','font-size':'fontSize','font-weight':'fontWeight','dominant-baseline':'dominantBaseline','stop-color':'stopColor','stop-opacity':'stopOpacity'};
const isSpaLink = href => /^\/(?:imports|stock|planning|production|tools|orders|reports|job-cards|search|administration|inventory|master-data|dispatch)(?:[/?#]|$)/.test(href) || href==='/';
function i(type, input, key) {
  const props={...input};
  if(key!==undefined && key!==null) props.key=key;
  if(typeof type==='string') {
    for(const [from,to] of Object.entries(attrMap)) if(from in props){props[to]=props[from];delete props[from];}
    if((type==='input'||type==='textarea'||type==='select') && (props.value!=null||props.checked!=null) && !props.onChange && !props.readOnly && !props.disabled) {
      if(props.onInput) props.onChange=()=>{};
      else if(type!=='select') props.readOnly=true;
    }
    if(type==='a' && typeof props.href==='string') {
      const raw=props.href, internal=raw.startsWith('#/'), same=internal||isSpaLink(raw);
      if(same&&!props.download) {
        if(internal) props.href=plannerDestination(raw);
        if(props.target==='_top') delete props.target;
        const original=props.onClick;
        props.onClick=event=>{
          original?.(event);
          if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||props.target==='_blank') return;
          event.preventDefault();
          internal?navigatePlanner(raw):navigateHost(raw);
        };
      }
    }
  }
  // Preact allowed unkeyed nested arrays. A child without a key is keyed by its place; the "@" keeps that apart from
  // explicit keys, which are often plain numbers too.
  const keyChildren = children => Array.isArray(children) ? children.map((child,index)=>Array.isArray(child)?keyChildren(child):isValidElement(child)&&child.key==null?cloneElement(child,{key:'@'+index}):child) : children;
  if(Array.isArray(props.children)) props.children=keyChildren(props.children);
  return createElement(type,props);
}
var Bp = Date.UTC(1899, 11, 30),
  Ji = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ],
  tp = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  qp = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ],
  ei = (p) => (p < 10 ? "0" : "") + p;
function I(p, a = "dd-mmm") {
  if (!p || !(p > 0)) return "";
  let o = new Date(Bp + Math.floor(p) * 86400000),
    r = o.getUTCFullYear(),
    n = o.getUTCMonth(),
    v = o.getUTCDate(),
    c = o.getUTCDay(),
    date = ei(v) + "/" + ei(n + 1) + "/" + r;
  switch (a) {
    case "ddd dd-mmm":
    case "ddd dd-mmm-yy":
    case "ddd d mmm":
    case "dddd dd-mmm":
    case "dddd d mmmm":
    case "dddd dd-mmm-yyyy":
      return (a.startsWith("dddd") ? qp[c] : tp[c]) + " " + date;
    case "ddd":
      return tp[c];
    case "iso":
      return r + "-" + ei(n + 1) + "-" + ei(v);
    default:
      return date;
  }
}
function gi(p) {
  if (!p || !(p > 0)) return "";
  let a = Math.floor(p),
    o = Math.round((p - a) * 1440);
  if (o >= 1440) o = 1439;
  return I(a, "dd-mmm") + " " + ei(Math.floor(o / 60)) + ":" + ei(o % 60);
}
function ii() {
  return (Date.parse(todayISO()) - Bp) / 86400000;
}
function Br() {
  const [day, time] = nowLocalDateTime().split("T");
  const [hours, minutes] = time.split(":").map(Number);
  return (Date.parse(day) - Bp) / 86400000 + (hours * 60 + minutes) / 1440;
}
var li = (p) => {
  if (!p) return 0;
  let [a, o, r] = p.split("-").map(Number);
  return Math.round((Date.UTC(a, o - 1, r) - Bp) / 86400000);
};
function di(p) {
  const value = String(p || "");
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? I(li(value), "dd-mmm") : value;
}
function hi(p) {
  if (!p) return "";
  let a = Math.round((Br() - p) * 1440);
  if (a < 1) return "just now";
  if (a < 60) return a + " min ago";
  if (a < 1440) return Math.round(a / 60) + " h ago";
  return gi(p);
}
const plannerNumberFormats = new Map();
function plannerNumber(value, digits) {
  let format = plannerNumberFormats.get(digits);
  if (!format) {
    format = new Intl.NumberFormat("en-IN", {minimumFractionDigits:0,maximumFractionDigits:digits});
    if (Number.isInteger(digits)) plannerNumberFormats.set(digits, format);
  }
  return format.format(Number(value));
}
var P = (p, a = 0) =>
    p === null || p === void 0 || p === "" || isNaN(p)
      ? ""
      : plannerNumber(p, a),
  R = (p) => P(p, p >= 100 ? 0 : 1),
  fi = (p) =>
    p === null || p === void 0 || isNaN(p) ? "" : Math.round(p * 100) + "%",
  _p = (p) =>
    p >= 1e5
      ? (p / 1e5).toFixed(p >= 1e6 ? 0 : 1) + " L"
      : p >= 1000
        ? (p / 1000).toFixed(p >= 1e4 ? 0 : 1) + "K"
        : P(p),
  Aa = () => {},
  Qa = (p) => (Aa = p);
async function L(path, data, method) {
  const writing = data !== undefined || (method && method !== "GET");
  if (writing) sharedReads.clear();
  const result=await plannerRequest(path,{
    method:method || (data===undefined?"GET":"POST"),
    headers:{"x-jki":"1", ...(data===undefined?{}:{"content-type":"application/json"})},
    ...(data===undefined?{}:{body:JSON.stringify(data)})
  });
  if (writing || result.status===401) sharedReads.clear();
  if(result.status===401 && !path.startsWith("/api/login") && !path.startsWith("/api/session")) Aa();
  return result;
}
// Any file size: a file above the limit of the web host goes in parts.
async function sendFile(path, blob, headers) {
  try {
    return await withFile(blob,{},(body,extra)=>plannerRequest(path,{method:"POST",body,headers:{"x-jki":"1","content-type":"application/octet-stream",...headers,...extra}}),uploadExpired);
  } catch (error) {
    return {ok:false,status:error?.status,error:plainMessage(error?.message,"The file could not be uploaded. Try again.")};
  }
}
async function zi(path, file, reportDate="", unit="", scope="") {
  const {body,headers} = path.startsWith("/api/nath/pendency/") ? await pendencyUploadBody(file) : {body:file,headers:{}};
  sharedReads.clear();
  const result = await sendFile(path,body,{
    ...headers,
    "x-file-name":encodeURIComponent(file.name),
    ...(reportDate?{"x-erp-report-date":reportDate}:{}),
    ...(unit?{"x-erp-unit":unit}:{}),
    ...(scope?{"x-erp-pendency-scope":scope}:{}),
    "x-file-time":String(file.lastModified?file.lastModified/86400000+25569:0)
  });
  sharedReads.clear();
  return result;
}
var kp = new Set(),
  xi = 0,
  Cp = !1,
  Fp = new Set();
function Ha(p) {
  Tp(liveStatus()==='live');
  const state=watchLive(()=>Tp(liveStatus()==='live'));
  let timer;
  const changes=watchChanges(change=>{
    clearTimeout(timer);
    timer=setTimeout(C,350);
    p?.(change);
  });
  return ()=>{clearTimeout(timer);state();changes();};
}
function Tp(p) {
  if (p !== Cp) {
    Cp = p;
    for (let a of Fp) a(p);
  }
}
function _r(live) {
  let [p, a] = Z(xi);
  return (
    s(() => {
      if (!live) return;
      kp.add(a);
      a(xi);
      return () => kp.delete(a);
    }, [live]),
    p
  );
}
function Pa() {
  let [p, a] = Z(Cp);
  return (
    s(() => {
      return Fp.add(a), () => Fp.delete(a);
    }, []),
    p
  );
}
var C = () => {
  sharedReads.clear();
  xi++;
  for (let p of kp) p(xi);
};
var sharedReads=new Map();
function sharedRead(path, refresh) {
  if(!refresh && sharedReads.has(path))return sharedReads.get(path);
  const request=L(path).finally(()=>{
    if(sharedReads.get(path)===request)sharedReads.delete(path);
  });
  sharedReads.set(path,request);
  return request;
}
function B(p, a = [], { live: o = true } = {}) {
  const {owners}=useOwners();
  const revision=_r(o), [state,setState]=Z({data:null,loading:true,error:"",requestKey:p});
  const sequence=Ki(0);
  const load=Ua(async (refresh) => {
    if(!p)return;
    const id=++sequence.current;
    setState(old=>old.requestKey===p?{...old,loading:!old.data,refreshing:!!old.data}
      :{data:null,loading:true,error:"",requestKey:p});
    const result=await sharedRead(scopedPath(p,owners),refresh);
    if(id!==sequence.current)return;
    if(result.ok===false) {
      setState(old=>({data:old.requestKey===p?old.data:null,loading:false,refreshing:false,error:result.error,requestKey:p}));
    } else setState({data:result,loading:false,refreshing:false,error:"",requestKey:p});
    return result;
  },[p,owners]);
  const reload=Ua(()=>load(true),[load]);
  s(()=>{load(false);return ()=>{sequence.current++;};},[p,owners,o?revision:0,...a]);
  return {...(state.requestKey===p?state:{data:null,loading:!!p,error:"",requestKey:p}),reload};
}
function Ra() { return Lp(PlannerRoute); }
var ci = (path) => navigatePlanner(path),
  $i = {
    get(p, a = null) {
      try {
        let o = localStorage.getItem("jki." + p);
        return o === null ? a : JSON.parse(o);
      } catch {
        return a;
      }
    },
    set(p, a) {
      try {
        localStorage.setItem("jki." + p, JSON.stringify(a));
      } catch {}
    },
  },
  Na = { WHITE: 1, LIGHT: 2, MEDIUM: 3, DARK: 4, BLACK: 5 },
  Ui = {
    planner: "Planner",
    director: "Director",
    dyehouse: "Dye house",
    merch: "Merchandiser",
    greige: "Greige / lot making",
    lab: "Lab dip",
    finishing: "Finishing",
  };
var Vi = (p) => {
  let a = ["#D70F16", "#1D1D1F", "#8E0A0F", "#6E6E73", "#B30C12", "#3A3A3C"],
    o = 0;
  for (let r of String(p)) o = (o * 31 + r.charCodeAt(0)) >>> 0;
  return a[o % a.length];
};
var Ma = {
  today: i(
    X,
    {
      children: [
        i("path", { d: "M3 10.5 12 4l9 6.5" }, void 0, !1, void 0, this),
        i("path", { d: "M5 9.5V20h14V9.5" }, void 0, !1, void 0, this),
        i("path", { d: "M10 20v-5h4v5" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  grid: i(
    X,
    {
      children: [
        i(
          "rect",
          { x: "3", y: "3", width: "7", height: "7", rx: "1.5" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "rect",
          { x: "14", y: "3", width: "7", height: "7", rx: "1.5" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "rect",
          { x: "3", y: "14", width: "7", height: "7", rx: "1.5" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "rect",
          { x: "14", y: "14", width: "7", height: "7", rx: "1.5" },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  issue: i(
    X,
    {
      children: [
        i("path", { d: "M5 12l4 4L19 6" }, void 0, !1, void 0, this),
        i("path", { d: "M3 21h18" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  closing: i(
    X,
    {
      children: [
        i(
          "rect",
          { x: "4", y: "3", width: "16", height: "18", rx: "2" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i("path", { d: "M8 8h8M8 12h8M8 16h5" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  orders: i(
    X,
    {
      children: i(
        "path",
        { d: "M4 6h16M4 12h16M4 18h10" },
        void 0,
        !1,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  ),
  lots: i(
    X,
    {
      children: [
        i("path", { d: "M12 3 3 8l9 5 9-5-9-5z" }, void 0, !1, void 0, this),
        i("path", { d: "M3 13l9 5 9-5" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  hold: i(
    X,
    {
      children: [
        i(
          "rect",
          { x: "6", y: "5", width: "4", height: "14", rx: "1" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "rect",
          { x: "14", y: "5", width: "4", height: "14", rx: "1" },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  calendar: i(
    X,
    {
      children: [
        i(
          "rect",
          { x: "3", y: "5", width: "18", height: "16", rx: "2" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i("path", { d: "M3 10h18M8 3v4M16 3v4" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  pin: i(
    X,
    {
      children: [
        i(
          "path",
          { d: "M12 21s-6-5.6-6-10a6 6 0 0 1 12 0c0 4.4-6 10-6 10z" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i("circle", { cx: "12", cy: "11", r: "2.2" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  chart: i(
    X,
    {
      children: i(
        "path",
        { d: "M4 20V10M10 20V4M16 20v-7M22 20H2" },
        void 0,
        !1,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  ),
  tracker: i(
    X,
    {
      children: [
        i("path", { d: "M9 6h11M9 12h11M9 18h11" }, void 0, !1, void 0, this),
        i(
          "path",
          { d: "M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  download: i(
    X,
    {
      children: [
        i("path", { d: "M12 4v11M7 10l5 5 5-5" }, void 0, !1, void 0, this),
        i("path", { d: "M4 20h16" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  upload: i(
    X,
    {
      children: [
        i("path", { d: "M12 16V5M7 10l5-5 5 5" }, void 0, !1, void 0, this),
        i("path", { d: "M4 20h16" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  machine: i(
    X,
    {
      children: [
        i(
          "rect",
          { x: "3", y: "4", width: "18", height: "14", rx: "2" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i("circle", { cx: "12", cy: "11", r: "4" }, void 0, !1, void 0, this),
        i("path", { d: "M7 21h10" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  merch: i(
    X,
    {
      children: [
        i("circle", { cx: "9", cy: "8", r: "3.5" }, void 0, !1, void 0, this),
        i(
          "path",
          { d: "M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "path",
          { d: "M16 4.5a3.5 3.5 0 0 1 0 7M18 14.6c1.7.7 3 2.5 3.5 5.4" },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  colour: i(
    X,
    {
      children: [
        i("circle", { cx: "12", cy: "12", r: "9" }, void 0, !1, void 0, this),
        i("circle", { cx: "8", cy: "10", r: "1.4" }, void 0, !1, void 0, this),
        i(
          "circle",
          { cx: "12", cy: "7.5", r: "1.4" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i("circle", { cx: "16", cy: "10", r: "1.4" }, void 0, !1, void 0, this),
        i(
          "path",
          { d: "M12 21c-1.5-2 0-4 2-4h2a5 5 0 0 0 5-5" },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  settings: i(
    X,
    {
      children: [
        i("circle", { cx: "12", cy: "12", r: "3" }, void 0, !1, void 0, this),
        i(
          "path",
          {
            d: "M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
          },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  users: i(
    X,
    {
      children: [
        i("circle", { cx: "12", cy: "8", r: "4" }, void 0, !1, void 0, this),
        i(
          "path",
          { d: "M4 21c1-4.4 4.2-6.5 8-6.5s7 2.1 8 6.5" },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  data: i(
    X,
    {
      children: [
        i(
          "ellipse",
          { cx: "12", cy: "5.5", rx: "8", ry: "2.5" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "path",
          { d: "M4 5.5v13c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5v-13" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "path",
          { d: "M4 12c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5" },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  search: i(
    X,
    {
      children: [
        i("circle", { cx: "11", cy: "11", r: "7" }, void 0, !1, void 0, this),
        i("path", { d: "M20 20l-3.5-3.5" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  refresh: i(
    X,
    {
      children: [
        i(
          "path",
          { d: "M20 11a8 8 0 0 0-14.6-4.5L4 8" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i("path", { d: "M4 3v5h5" }, void 0, !1, void 0, this),
        i(
          "path",
          { d: "M4 13a8 8 0 0 0 14.6 4.5L20 16" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i("path", { d: "M20 21v-5h-5" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  check: i(
    X,
    {
      children: i(
        "path",
        { d: "M5 12.5l4.5 4.5L19 7" },
        void 0,
        !1,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  ),
  x: i(
    X,
    {
      children: i(
        "path",
        { d: "M6 6l12 12M18 6 6 18" },
        void 0,
        !1,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  ),
  minus: i(
    X,
    { children: i("path", { d: "M6 12h12" }, void 0, !1, void 0, this) },
    void 0,
    !1,
    void 0,
    this,
  ),
  half: i(
    X,
    {
      children: [
        i("circle", { cx: "12", cy: "12", r: "8" }, void 0, !1, void 0, this),
        i(
          "path",
          { d: "M12 4a8 8 0 0 1 0 16z", fill: "currentColor", stroke: "none" },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  menu: i(
    X,
    {
      children: i(
        "path",
        { d: "M4 7h16M4 12h16M4 17h16" },
        void 0,
        !1,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  ),
  logout: i(
    X,
    {
      children: [
        i(
          "path",
          { d: "M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i("path", { d: "M10 16l-4-4 4-4M6 12h10" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  lock: i(
    X,
    {
      children: [
        i(
          "rect",
          { x: "5", y: "11", width: "14", height: "10", rx: "2" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i("path", { d: "M8 11V8a4 4 0 0 1 8 0v3" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  print: i(
    X,
    {
      children: [
        i("path", { d: "M7 9V3h10v6" }, void 0, !1, void 0, this),
        i(
          "rect",
          { x: "3", y: "9", width: "18", height: "8", rx: "2" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i("path", { d: "M7 14h10v7H7z" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  alert: i(
    X,
    {
      children: [
        i("path", { d: "M12 3 2 20h20L12 3z" }, void 0, !1, void 0, this),
        i("path", { d: "M12 10v4M12 17.5v.5" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  info: i(
    X,
    {
      children: [
        i("circle", { cx: "12", cy: "12", r: "9" }, void 0, !1, void 0, this),
        i("path", { d: "M12 11v6M12 7.5v.5" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  plus: i(
    X,
    {
      children: i("path", { d: "M12 5v14M5 12h14" }, void 0, !1, void 0, this),
    },
    void 0,
    !1,
    void 0,
    this,
  ),
  trash: i(
    X,
    {
      children: i(
        "path",
        { d: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" },
        void 0,
        !1,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  ),
  arrow: i(
    X,
    {
      children: i(
        "path",
        { d: "M5 12h14M13 6l6 6-6 6" },
        void 0,
        !1,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  ),
  back: i(
    X,
    {
      children: i(
        "path",
        { d: "M19 12H5M11 6l-6 6 6 6" },
        void 0,
        !1,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  ),
  play: i(
    X,
    { children: i("path", { d: "M7 4l13 8-13 8z" }, void 0, !1, void 0, this) },
    void 0,
    !1,
    void 0,
    this,
  ),
  undo: i(
    X,
    {
      children: [
        i("path", { d: "M9 14 4 9l5-5" }, void 0, !1, void 0, this),
        i("path", { d: "M4 9h10a6 6 0 0 1 0 12h-3" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  file: i(
    X,
    {
      children: [
        i(
          "path",
          { d: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i("path", { d: "M14 3v6h6" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  phone: i(
    X,
    {
      children: [
        i(
          "rect",
          { x: "7", y: "2", width: "10", height: "20", rx: "2" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i("path", { d: "M11 18h2" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  wifi: i(
    X,
    {
      children: [
        i(
          "path",
          {
            d: "M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0",
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "circle",
          { cx: "12", cy: "19.5", r: "1", fill: "currentColor" },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  sun: i(
    X,
    {
      children: [
        i("circle", { cx: "12", cy: "12", r: "4" }, void 0, !1, void 0, this),
        i(
          "path",
          {
            d: "M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
          },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  moon: i(
    X,
    {
      children: i(
        "path",
        { d: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" },
        void 0,
        !1,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  ),
  flask: i(
    X,
    {
      children: [
        i(
          "path",
          {
            d: "M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3",
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i("path", { d: "M7.5 14h9" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  down: i(
    X,
    { children: i("path", { d: "M6 9l6 6 6-6" }, void 0, !1, void 0, this) },
    void 0,
    !1,
    void 0,
    this,
  ),
  edit: i(
    X,
    {
      children: [
        i("path", { d: "M4 20h4L19 9l-4-4L4 16z" }, void 0, !1, void 0, this),
        i("path", { d: "M13 7l4 4" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  box: i(X, {
    children: [
      i("path", { d: "M12 3l8.5 4.5v9L12 21l-8.5-4.5v-9z" }),
      i("path", { d: "M3.5 7.5L12 12l8.5-4.5" }),
      i("path", { d: "M12 12v9" }),
      i("path", { d: "M7.8 5.3l8.4 4.5" }),
    ],
  }),
  roll: i(
    X,
    {
      children: [
        i(
          "ellipse",
          { cx: "7", cy: "12", rx: "3.2", ry: "7" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "path",
          { d: "M7 5h10c1.8 0 3.2 3.1 3.2 7s-1.4 7-3.2 7H7" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "ellipse",
          { cx: "7", cy: "12", rx: "1", ry: "2.2" },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  tv: i(
    X,
    {
      children: [
        i(
          "rect",
          { x: "3", y: "4", width: "18", height: "12", rx: "2" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i("path", { d: "M8 20h8M12 16v4" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  truck: i(
    X,
    {
      children: [
        i("path", { d: "M3 6h11v10H3z" }, void 0, !1, void 0, this),
        i("path", { d: "M14 9h4l3 3v4h-7" }, void 0, !1, void 0, this),
        i(
          "circle",
          { cx: "7", cy: "17.5", r: "1.8" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "circle",
          { cx: "17", cy: "17.5", r: "1.8" },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  repeat: i(
    X,
    {
      children: [
        i("path", { d: "M17 3l3 3-3 3" }, void 0, !1, void 0, this),
        i("path", { d: "M4 11V9a3 3 0 0 1 3-3h13" }, void 0, !1, void 0, this),
        i("path", { d: "M7 21l-3-3 3-3" }, void 0, !1, void 0, this),
        i("path", { d: "M20 13v2a3 3 0 0 1-3 3H4" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  ruler: i(
    X,
    {
      children: [
        i("path", { d: "M3 17 17 3l4 4L7 21z" }, void 0, !1, void 0, this),
        i(
          "path",
          { d: "M7 13l2 2M10 10l2 2M13 7l2 2" },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  expand: i(
    X,
    {
      children: i(
        "path",
        { d: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" },
        void 0,
        !1,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  ),
  swatch: i(
    X,
    {
      children: [
        i(
          "rect",
          { x: "4", y: "4", width: "16", height: "16", rx: "3" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i("path", { d: "M4 14l5-5 4 4 3-3 4 4" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
  up: i(
    X,
    { children: i("path", { d: "M6 15l6-6 6 6" }, void 0, !1, void 0, this) },
    void 0,
    !1,
    void 0,
    this,
  ),
  rules: i(
    X,
    {
      children: [
        i(
          "path",
          { d: "M4 6h8M16 6h4M4 12h2M10 12h10M4 18h10M18 18h2" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i("circle", { cx: "14", cy: "6", r: "2" }, void 0, !1, void 0, this),
        i("circle", { cx: "8", cy: "12", r: "2" }, void 0, !1, void 0, this),
        i("circle", { cx: "16", cy: "18", r: "2" }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  ),
};
function F({ n: p, size: a, style: o }) {
  return i(
    "svg",
    {
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.8",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      width: a,
      height: a,
      style: o,
      "aria-hidden": "true",
      children: Ma[p] || Ma.info,
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
function U({ kind: p = "", size: a = "", icon: o, children: r, ...n }) {
  return i(
    "button",
    {
      type: "button",
      class: `btn ${p} ${a}`,
      ...n,
      children: [o && i(F, { n: o }, void 0, !1, void 0, this), r],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function ri({ name: p, seq: a }) {
  let o = a || Na[p] || 3;
  if (!p) return null;
  return i(
    "span",
    { class: `shade s${o}`, children: p },
    void 0,
    !1,
    void 0,
    this,
  );
}
var La = {
    Planned: "good",
    "On hold": "warn",
    "In issued plan": "info",
    "Below min lot": "warn",
    "No machine fits lot size": "crit",
    "Missing GSM / width": "crit",
    "Below 0.1 kg": "",
    "Closed from dyeing": "",
    "Closed manually (TRACKER)": "",
    "Outside Dyeing Scope": "",
    "Check order unit": "warn",
    "Below minimum load": "warn",
    "Above machine capacity": "crit",
    "Waiting for a machine slot": "warn",
    "No compatible machine": "warn",
    "No balance to dye": "",
    Closed: "good",
    "Part closed": "warn",
    "Not done": "crit",
    Done: "good",
    "Part done": "warn",
    open: "",
    OVERDUE: "crit",
    LATE: "warn",
    "On time": "good",
    "Not planned": "warn",
    "No delivery date": "",
    "In carried lot": "info",
    "Waiting for greige": "warn",
    issued: "info",
    done: "good",
    cancelled: "",
  },
  Sr = (p) =>
    typeof p !== "string"
      ? ""
      : /^Not planned \(rule/.test(p)
        ? "warn"
        : /^Waiting for min/.test(p)
          ? "warn"
          : /^No machine allowed/.test(p)
            ? "crit"
            : "";
function M({ children: p, kind: a, title: o }) {
  let r = a !== void 0 ? a : La[p] || Sr(p);
  return i(
    "span",
    { class: `badge ${r}`, title: o, children: p },
    void 0,
    !1,
    void 0,
    this,
  );
}
function Ti({ r: p }) {
  if (!p) return null;
  let a =
    p === "OVERDUE"
      ? "alert"
      : p === "LATE"
        ? "alert"
        : p === "On time"
          ? "check"
          : null;
  return i(
    "span",
    {
      class: `badge ${La[p] || ""}`,
      children: [
        a && i(F, { n: a }, void 0, !1, void 0, this),
        p === "OVERDUE" ? "Overdue" : p === "LATE" ? "Late" : p,
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function Ai({ r: p, short: a }) {
  if (!p || !p.kind) return null;
  if (p.kind === "combined" && p.mixedFresh?.length) return i(M,{kind:"info",title:"Mixed bath — existing lot "+(p.existingLots||p.openLots||"")+" keeps its KG and Job Cards; "+p.mixedFresh.map(m=>m.oid+" ("+m.kg+" KG)").join(", ")+" fresh, with its own greige and a new lot at Lot Making",children:"MIXED BATH"});
  if (p.kind === "combined") return i(M,{kind:"info",title:"Existing ERP batch — original KG and job card allocation retained",children:p.tag==="EXISTING LOT"?"EXISTING LOT":"COMBINED LOT"});
  if (p.kind === "carry")
    return i(
      M,
      {
        kind: "info",
        title: p.tag,
        children: a ? "CARRIED" : p.tag || "CARRIED",
      },
      void 0,
      !1,
      void 0,
      this,
    );
  if (p.kind === "redye")
    return i(
      M,
      { kind: "crit", title: p.tag, children: "RE-DYE" },
      void 0,
      !1,
      void 0,
      this,
    );
  if (p.kind === "short")
    return i(
      M,
      { kind: "warn", title: p.tag, children: "METRES SHORT" },
      void 0,
      !1,
      void 0,
      this,
    );
  if (p.kind === "book")
    return i(
      M,
      { kind: "info", title: p.tag, children: "BOOKED" },
      void 0,
      !1,
      void 0,
      this,
    );
  if (p.tag && p.tag.startsWith("PRE-PLAN"))
    return i(
      M,
      { kind: "good", title: p.tag, children: a ? "PRE-PLAN" : p.tag },
      void 0,
      !1,
      void 0,
      this,
    );
  return null;
}
function Wi({ text: p, small: a }) {
  if (!p) return null;
  let o = p.endsWith("?");
  return i(
    "span",
    {
      class: `swatch ${o ? "sug" : ""} ${a ? "small" : ""}`,
      title: o
        ? "Suggested from the last supply - not confirmed"
        : "Shade standard",
      children: [i(F, { n: "swatch" }, void 0, !1, void 0, this), p],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function ki({ v: p, kind: a = "" }) {
  let o = Math.max(0, Math.min(1, p || 0));
  return i(
    "div",
    {
      class: `meter ${a}`,
      role: "meter",
      "aria-valuenow": Math.round(o * 100),
      children: i(
        "i",
        { style: { width: o * 100 + "%" } },
        void 0,
        !1,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
function sr() {
  return i("span", { class: "spinner" }, void 0, !1, void 0, this);
}
function T({ text: p, read }) {
  // The first load failed: say so and offer another try instead of loading rows that never end.
  if (read?.error) return i(PlanRequestError, { message: read.error, retry: read.reload });
  // Without its own text it stands for a list or page: grey rows keep the layout calm until the data arrives.
  if(!p)return i("div",{class:"load-rows",role:"status",children:[i("span",{class:"load-text",children:"Loading…"},"text"),...[62,100,100,84].map((width,n)=>i("span",{class:"load-row","aria-hidden":"true",style:{width:width+"%"}},"row"+n))]});
  return i(
    "div",
    { class: "loading", children: [i(sr, {}, void 0, !1, void 0, this), p] },
    void 0,
    !0,
    void 0,
    this,
  );
}
function S({ icon: p = "info", title: a, children: o }) {
  return i(
    "div",
    {
      class: "empty",
      children: [
        i(F, { n: p }, void 0, !1, void 0, this),
        i(
          "div",
          { class: "bold mt8", style: { color: "var(--ink-2)" }, children: a },
          void 0,
          !1,
          void 0,
          this,
        ),
        o &&
          i(
            "div",
            { class: "mt8 small", children: o },
            void 0,
            !1,
            void 0,
            this,
          ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function V({ kind: p = "info", icon: a, children: o }) {
  return i(
    "div",
    {
      class: `notice ${p}`,
      children: [
        i(
          F,
          {
            n: a || (p === "good" ? "check" : p === "info" ? "info" : "alert"),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i("div", { class: "grow", children: o }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function N({ label: p, hint: a, children: o, style: r }) {
  return i(
    "div",
    {
      class: "field",
      style: r,
      children: [
        p && i("label", { children: p }, void 0, !1, void 0, this),
        o,
        a && i("div", { class: "hint", children: a }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function pi({ value: p, options: a, onChange: o }) {
  return i(
    "div",
    {
      class: "seg",
      role: "tablist",
      children: a.map((r) => {
        let [n, v] = Array.isArray(r) ? r : [r, r];
        return i(
          "button",
          {
            type: "button",
            class: p === n ? "on" : "",
            onClick: () => o(n),
            children: v,
          },
          void 0,
          !1,
          void 0,
          this,
        );
      }),
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
function usePlannerDialog(onClose, title) {
  const ref = Ki(null);
  s(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const root = dialog.getRootNode();
    const previous = root.activeElement || document.activeElement;
    dialog.focus({ preventScroll: true });
    return () => {
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return {
    ref,
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': typeof title === 'string' ? title : undefined,
    tabIndex: -1,
    onKeyDown(event) {
      // React passes on events of dialogs opened from here that live elsewhere in the document; those keys are theirs.
      if (!event.currentTarget.contains(event.target)) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose?.();
      }
      if (event.key !== 'Tab') return;
      const dialog = event.currentTarget;
      const controls = [...dialog.querySelectorAll('button,a[href],input,select,textarea,summary,[tabindex]')]
        .filter(element => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length);
      const first = controls[0];
      const last = controls.at(-1);
      if (!first || event.target === dialog || event.target === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    },
  };
}
function Xi({ title: p, children: a, onClose: o, footer: r, wide: n }) {
  const dialog = usePlannerDialog(o, p);
  return (
    i(
      "div",
      {
        class: "overlay center",
        onClick: (v) => v.target === v.currentTarget && o && o(),
        children: i(
          "div",
          {
            class: "modal",
            style: n ? { width: "min(760px, 100%)" } : null,
            ...dialog,
            children: [
              i(
                "div",
                {
                  class: "mh",
                  children: i("h2", { children: p }, void 0, !1, void 0, this),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i("div", { class: "mb", children: a }, void 0, !1, void 0, this),
              r &&
                i(
                  "div",
                  { class: "mf", children: r },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
      },
      void 0,
      !1,
      void 0,
      this,
    )
  );
}
function wi({ title: p, sub: a, children: o, onClose: r, footer: n, wide }) {
  const dialog = usePlannerDialog(r, p);
  return (
    i(
      "div",
      {
        class: "overlay",
        onClick: (v) => v.target === v.currentTarget && r && r(),
        children: i(
          "div",
          {
            class: "drawer" + (wide ? " drawer-wide" : ""),
            ...dialog,
            children: [
              i(
                "div",
                {
                  class: "dh",
                  children: [
                    i(
                      "div",
                      {
                        class: "grow",
                        children: [
                          i(
                            "h2",
                            { class: "ellipsis", children: p },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          a &&
                            i(
                              "div",
                              { class: "small muted", children: a },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      U,
                      {
                        kind: "ghost icon",
                        icon: "x",
                        onClick: r,
                        "aria-label": "Close",
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i("div", { class: "db", children: o }, void 0, !1, void 0, this),
              n &&
                i(
                  "div",
                  { class: "df", children: n },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
      },
      void 0,
      !1,
      void 0,
      this,
    )
  );
}
var qa = Rp(null);
// One confirmation for the whole planner. It uses the shared dialog, so it opens above any other dialog - a planner
// drawer or a shared one - and gives the focus back. Every question gets an answer: a caller never waits for ever.
function up({ children: p }) {
  const [question,setQuestion]=Z(null), waiting=Ki(null);
  const answer=Ua(value=>{
    const resolve=waiting.current;
    waiting.current=null;
    setQuestion(old=>old&&{...old,open:false});
    resolve?.(value);
  },[]);
  const ask=Ua(next=>new Promise(resolve=>{
    waiting.current?.(false);
    waiting.current=resolve;
    setQuestion({...next,open:true});
  }),[]);
  s(()=>()=>{waiting.current?.(false);waiting.current=null;},[]);
  return i(qa.Provider,{value:ask,children:[
    p,
    i(ConfirmDialog,{question,answer},"confirm"),
  ]});
}
var vi = () => Lp(qa),
  Ta = Rp(() => {});
function Ca({ children: p }) {
  let [a, o] = Z([]),
    r = (n, v = "", c = 4500) => {
      // An open shared dialog hides the planner behind it, messages included: show the message above the dialog.
      if (document.querySelector('[role="dialog"][data-state="open"],[role="alertdialog"][data-state="open"]')) {
        (v === "err" ? appToast.error : v === "ok" ? appToast.success : appToast)(n, { duration: c, style: { whiteSpace: "pre-line" } });
        return;
      }
      let d = Math.random();
      o((h) => [...h.slice(-3), { id: d, text: n, kind: v }]),
        setTimeout(() => o((h) => h.filter((l) => l.id !== d)), c);
    };
  return i(
    Ta.Provider,
    {
      value: r,
      children: [
        p,
        i(
          "div",
          {
            class: "toasts",
            "aria-live": "polite",
            children: a.map((n) =>
              i(
                "div",
                {
                  class: `toast ${n.kind}`,
                  onClick: () => o((v) => v.filter((c) => c.id !== n.id)),
                  children: [
                    i(
                      F,
                      {
                        n:
                          n.kind === "err"
                            ? "alert"
                            : n.kind === "ok"
                              ? "check"
                              : "info",
                        size: 18,
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      { style: { whiteSpace: "pre-line" }, children: n.text },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                n.id,
                !0,
                void 0,
                this,
              ),
            ),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
var u = () => Lp(Ta);
function j({
  cols: p,
  rows: a,
  keyOf: o,
  selected: r,
  onSelect: n,
  onRow: v,
  max: c = !0,
  empty: d,
}) {
  let h = r && a.length > 0 && a.every((l) => r.has(o(l)));
  // The lot reference names a row better than the day before it.
  const pin = p.findIndex((l) => l.h === "Lot ref" || l.h === "Lot refs") + (r ? 2 : 1);
  return i(
    "div",
    {
      class: `tablewrap ${c ? "max" : ""}`,
      children: [
        i(
          "table",
          {
            class: pin === 2 && !r || pin === 3 ? "t pin-" + pin : "t",
            children: [
              i(
                "thead",
                {
                  children: i(
                    "tr",
                    {
                      children: [
                        r &&
                          i(
                            "th",
                            {
                              class: "cb",
                              children: i(
                                "input",
                                {
                                  type: "checkbox",
                                  "aria-label": "Select all",
                                  checked: h,
                                  onChange: () => {
                                    let l = new Set(r);
                                    if (h) a.forEach((f) => l.delete(o(f)));
                                    else a.forEach((f) => l.add(o(f)));
                                    n(l);
                                  },
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        p.map((l) =>
                          i(
                            "th",
                            {
                              class: l.n ? "n" : "",
                              style: l.w ? { minWidth: l.w } : null,
                              title: l.title,
                              children: l.h,
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ),
                      ],
                    },
                    void 0,
                    !0,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "tbody",
                {
                  children: a.map((l, f) => {
                    let t = o ? o(l) : f,
                      g = r && r.has(t);
                    return i(
                      "tr",
                      {
                        class: `${g ? "sel" : ""} ${v ? "click" : ""}`,
                        onClick: v
                          ? (m) => {
                              if (m.target.closest("input,button,a,select"))
                                return;
                              v(l);
                            }
                          : null,
                        children: [
                          r &&
                            i(
                              "td",
                              {
                                class: "cb",
                                children: i(
                                  "input",
                                  {
                                    type: "checkbox",
                                    checked: g,
                                    "aria-label": "Select",
                                    onChange: () => {
                                      let m = new Set(r);
                                      g ? m.delete(t) : m.add(t), n(m);
                                    },
                                  },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          p.map((m) => {
                            let b = m.r(l);
                            return i(
                              "td",
                              {
                                class: m.cls || (m.n ? "n" : ""),
                                children:
                                  m.cls === "ids" || m.cls === "wrap"
                                    ? i(
                                        "div",
                                        {
                                          class: "clamp",
                                          title:
                                            typeof b === "string" ? b : void 0,
                                          children: b,
                                        },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      )
                                    : b,
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            );
                          }),
                        ],
                      },
                      t,
                      !0,
                      void 0,
                      this,
                    );
                  }),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        a.length === 0 &&
          (d || i(S, { title: "Nothing to show" }, void 0, !1, void 0, this)),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function Li({ rows: p }) {
  return i(
    "div",
    {
      class: "kvs",
      children: p
        .filter(Boolean)
        .map(([a, o]) =>
          o === "" || o === null || o === void 0
            ? null
            : i(
                X,
                {
                  children: [
                    i(
                      "div",
                      { class: "k", children: a },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i("div", { children: o }, void 0, !1, void 0, this),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
        ),
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
function Ci({ label: p, value: a, sub: o, hero: r, href }) {
  return i(
    href ? "a" : "div",
    {
      href, class: "card tile",
      children: [
        i("div", { class: "lbl", children: p }, void 0, !1, void 0, this),
        i(
          "div",
          { class: `val ${r ? "hero" : ""}`, children: a },
          void 0,
          !1,
          void 0,
          this,
        ),
        o && i("div", { class: "sub", children: o }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
var ti = null;
function Di(p, a) {
  if (!ti) {
    ti = document.createElement("div");
    ti.className = "tip";
    ti.setAttribute("role", "tooltip");
    plannerRoot?.appendChild(ti);
    window.addEventListener("scroll", ji, { capture: true, passive: true });
    window.addEventListener("resize", ji);
    window.addEventListener("blur", ji);
    window.addEventListener("hashchange", ji);
    window.addEventListener("pointercancel", ji);
  }
  (ti.textContent = ""), ti.appendChild(a), (ti.style.display = "block");
  let o = p.clientX + 14,
    r = p.clientY + 14,
    n = ti.offsetWidth,
    v = ti.offsetHeight;
  (ti.style.left = Math.max(8, Math.min(o, window.innerWidth - n - 8)) + "px"),
    (ti.style.top = Math.max(8, Math.min(r, window.innerHeight - v - 8)) + "px");
}
function ji() {
  if (ti) ti.style.display = "none";
}
function Ei(p, a) {
  let o = document.createElement("div");
  if (a) {
    let r = document.createElement("div");
    (r.className = "small muted"), (r.textContent = a), o.appendChild(r);
  }
  for (let [r, n, v] of p) {
    let c = document.createElement("div");
    c.className = "tr";
    let d = document.createElement("span");
    if (v) {
      let l = document.createElement("i");
      (l.className = "key"), (l.style.background = v), d.appendChild(l);
    }
    d.appendChild(document.createTextNode(r));
    let h = document.createElement("span");
    (h.className = "chart-tip-value"),
      (h.textContent = n),
      c.appendChild(d),
      c.appendChild(h),
      o.appendChild(c);
  }
  return o;
}
function ip({ name: p, color: a }) {
  return i(
    "span",
    {
      class: "avatar",
      style: { background: a },
      children: String(p || "?")
        .split(/\s+/)
        .map((o) => o[0])
        .join("")
        .slice(0, 2)
        .toUpperCase(),
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
var x = ({ href: p, children: a, kind: o = "", size: r = "sm" }) =>
  i(
    "a",
    {
      class: `btn ${o} ${r}`,
      href: scopedPath(p,useOwners().owners),
      download: !0,
      children: [i(F, { n: "download" }, void 0, !1, void 0, this), a],
    },
    void 0,
    !0,
    void 0,
    this,
  );
function Fi(p) {
  s(() => {
    let a = setTimeout(() => {
      let o = plannerRoot?.querySelector(".daychips .chip.on");
      if (o && o.parentElement) {
        let r = o.parentElement;
        r.scrollLeft = Math.max(
          0,
          o.offsetLeft - r.offsetLeft - (r.clientWidth - o.offsetWidth) / 2,
        );
      }
    }, 50);
    return () => clearTimeout(a);
  }, [p]);
}
function Qi(p, a = 300) {
  let [o, r] = Z(p);
  return (
    s(() => {
      let n = setTimeout(() => r(p), a);
      return () => clearTimeout(n);
    }, [p]),
    o
  );
}
function xr({ pin: p, setPin: a, onEnter: o, max: r = 8 }) {
  return (
    s(() => {
      let n = (v) => {
        if (/^\d$/.test(v.key)) a((c) => (c.length < r ? c + v.key : c));
        else if (v.key === "Backspace") a((c) => c.slice(0, -1));
        else if (v.key === "Enter") o();
      };
      return (
        window.addEventListener("keydown", n),
        () => window.removeEventListener("keydown", n)
      );
    }, [o]),
    i(
      X,
      {
        children: [
          i(
            "div",
            {
              class: "pindots",
              children: Array.from({ length: Math.max(4, p.length) }).map(
                (n, v) =>
                  i(
                    "i",
                    { class: v < p.length ? "on" : "" },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
              ),
            },
            void 0,
            !1,
            void 0,
            this,
          ),
          i(
            "div",
            {
              class: "pinpad",
              children: [
                ["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((n) =>
                  i(
                    "button",
                    {
                      type: "button",
                      onClick: () => a((v) => (v.length < r ? v + n : v)),
                      children: n,
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                ),
                i(
                  "button",
                  {
                    type: "button",
                    onClick: () => a(""),
                    "aria-label": "Clear",
                    style: { fontSize: "14px" },
                    children: "Clear",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
                i(
                  "button",
                  {
                    type: "button",
                    onClick: () => a((n) => (n.length < r ? n + "0" : n)),
                    children: "0",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
                i(
                  "button",
                  {
                    type: "button",
                    onClick: () => a((n) => n.slice(0, -1)),
                    "aria-label": "Delete",
                    children: i(
                      F,
                      { n: "back", size: 22 },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
        ],
      },
      void 0,
      !0,
      void 0,
      this,
    )
  );
}
function Fa({ onDone: p, app: a }) {
  let [o, r] = Z(null),
    [n, v] = Z(null),
    [c, d] = Z(""),
    [h, l] = Z(""),
    [f, t] = Z(!1);
  s(() => {
    L("/api/users/public").then((m) => {
      r(m.users || []);
      let b = $i.get("lastUser"),
        w = (m.users || []).find((J) => J.id === b);
      if (w) v(w);
    });
  }, []);
  let g = async () => {
    if (!n || c.length < 4 || f) return;
    t(!0), l("");
    let m = await L("/api/login", { id: n.id, pin: c });
    if ((t(!1), m.ok)) $i.set("lastUser", n.id), p();
    else l(m.error), d("");
  };
  if (
    (s(() => {
      if (c.length >= 4 && n) {
        let m = setTimeout(
          () => c.length >= 4 && g(),
          c.length === 4 ? 350 : 900,
        );
        return () => clearTimeout(m);
      }
    }, [c]),
    !o)
  )
    return i(T, {}, void 0, !1, void 0, this);
  return i(
    "div",
    {
      class: "login",
      children: i(
        "div",
        {
          class: "box",
          children: [
            i(Jbrand, { kind: "center" }),
            i(
              "div",
              {
                class: "card pad",
                children: !n
                  ? i(
                      X,
                      {
                        children: [
                          i(
                            "h2",
                            { children: "Who is signing in?" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              class: "usergrid mt16",
                              children: o.map((m) =>
                                i(
                                  "button",
                                  {
                                    type: "button",
                                    class: "usertile",
                                    onClick: () => {
                                      v(m), d(""), l("");
                                    },
                                    children: i(
                                      "div",
                                      {
                                        class: "row",
                                        children: [
                                          i(
                                            ip,
                                            { name: m.name, color: Vi(m.name) },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "div",
                                            {
                                              class: "grow",
                                              children: [
                                                i(
                                                  "div",
                                                  {
                                                    class: "nm ellipsis",
                                                    children: m.name,
                                                  },
                                                  void 0,
                                                  !1,
                                                  void 0,
                                                  this,
                                                ),
                                                i(
                                                  "div",
                                                  {
                                                    class: "rl",
                                                    children: Ui[m.role],
                                                  },
                                                  void 0,
                                                  !1,
                                                  void 0,
                                                  this,
                                                ),
                                              ],
                                            },
                                            void 0,
                                            !0,
                                            void 0,
                                            this,
                                          ),
                                        ],
                                      },
                                      void 0,
                                      !0,
                                      void 0,
                                      this,
                                    ),
                                  },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                              ),
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "p",
                            {
                              class: "small muted mt16",
                              children:
                                "Your name is not here? Ask the planner to add you (Setup > People & PINs).",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    )
                  : i(
                      X,
                      {
                        children: [
                          i(
                            "div",
                            {
                              class: "row",
                              children: [
                                i(
                                  U,
                                  {
                                    kind: "ghost icon",
                                    icon: "back",
                                    "aria-label": "Back",
                                    onClick: () => {
                                      v(null), d(""), l("");
                                    },
                                  },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                                i(
                                  ip,
                                  { name: n.name, color: Vi(n.name) },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "div",
                                  {
                                    class: "grow",
                                    children: [
                                      i(
                                        "div",
                                        { class: "bold", children: n.name },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "div",
                                        {
                                          class: "small muted",
                                          children: Ui[n.role],
                                        },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              class: "center mt16 ink2",
                              children: "Enter your PIN",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            xr,
                            { pin: c, setPin: d, onEnter: g },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          h &&
                            i(
                              "div",
                              {
                                class: "mt12",
                                children: i(
                                  V,
                                  { kind: "crit", children: h },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          i(
                            U,
                            {
                              kind: "primary big",
                              style: { width: "100%", marginTop: "14px" },
                              disabled: c.length < 4 || f,
                              onClick: g,
                              children: f ? "Signing in..." : "Sign in",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            i(
              "p",
              {
                class: "center tiny muted mt16",
                children: [
                  a && a.name,
                  " ",
                  a && a.version,
                  " - ",
                  a && (a.lan[0] || a.local),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
            i(Jfoot, {}),
          ],
        },
        void 0,
        !0,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
function Ba({ onDone: p, app: a }) {
  let [o, r] = Z(""),
    [n, v] = Z(""),
    [c, d] = Z(""),
    [h, l] = Z("");
  return i(
    "div",
    {
      class: "login",
      children: i(
        "form",
        {
          class: "box card pad",
          onSubmit: async (t) => {
            if ((t && t.preventDefault(), !/^\d{4,8}$/.test(n)))
              return l("The PIN must be 4 to 8 digits.");
            if (n !== c) return l("The two PINs are not the same.");
            let g = await L("/api/setup", { name: o, pin: n });
            if (g.ok) p();
            else l(g.error);
          },
          children: [
            i(Jbrand, { kind: "center", sub: "First start" }),
            i(
              "h2",
              { children: "Create the planner sign-in" },
              void 0,
              !1,
              void 0,
              this,
            ),
            i(
              "p",
              {
                class: "ink2 mt8",
                children:
                  "The planner runs the plan and adds everyone else (dye house, merchandisers, director) later, each with a name and a PIN.",
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            i(
              "div",
              {
                class: "col gap12 mt16",
                children: [
                  i(
                    N,
                    {
                      label: "Your name",
                      children: i(
                        "input",
                        {
                          class: "input",
                          value: o,
                          onInput: (t) => r(t.target.value),
                          placeholder: "e.g. Vipul",
                          autoFocus: !0,
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                  i(
                    N,
                    {
                      label: "PIN (4 to 8 digits)",
                      children: i(
                        "input",
                        {
                          class: "input",
                          type: "password",
                          inputMode: "numeric",
                          value: n,
                          onInput: (t) => v(t.target.value.replace(/\D/g, "")),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                  i(
                    N,
                    {
                      label: "PIN again",
                      children: i(
                        "input",
                        {
                          class: "input",
                          type: "password",
                          inputMode: "numeric",
                          value: c,
                          onInput: (t) => d(t.target.value.replace(/\D/g, "")),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                  h &&
                    i(
                      V,
                      { kind: "crit", children: h },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  i(
                    U,
                    {
                      kind: "primary big",
                      type: "submit",
                      disabled: !o.trim() || n.length < 4,
                      children: "Create and start",
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
            i(
              "p",
              {
                class: "tiny muted mt16",
                children: [a && a.name, " ", a && a.version],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
          ],
        },
        void 0,
        !0,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
function Vr() {
  let p = new Date().getHours();
  return p < 12 ? "Good morning" : p < 17 ? "Good afternoon" : "Good evening";
}
function Ii({
  onFiles: p,
  label: a,
  accept: o = ".xlsx,.xls,.xlsm",
  multiple: r = !0,
  busy: n,
}) {
  let [v, c] = Z(!1),
    d = Ki(null);
  return i(
    "div",
    {
      class: `drop ${v ? "over" : ""}`,
      role: "button",
      tabIndex: n ? -1 : 0,
      "aria-label": a,
      "aria-disabled": !!n,
      onClick: (event) => { if (!n && event.target !== d.current) d.current?.click(); },
      onKeyDown: (event) => {
        if (event.target !== event.currentTarget || n) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          d.current?.click();
        }
      },
      onDragOver: (h) => {
        h.preventDefault(), c(!0);
      },
      onDragLeave: () => c(!1),
      onDrop: (h) => {
        if ((h.preventDefault(), c(!1), !n)) p([...h.dataTransfer.files]);
      },
      children: [
        i(
          "input",
          {
            ref: d,
            type: "file",
            accept: o,
            multiple: r,
            class: "hide",
            disabled: !!n,
            onChange: (h) => {
              p([...h.target.files]), (h.target.value = "");
            },
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        n
          ? i(
              "div",
              {
                class: "row",
                style: { justifyContent: "center" },
                children: [
                  i("span", { class: "spinner" }, void 0, !1, void 0, this),
                  n,
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            )
          : i(
              X,
              {
                children: [
                  i(F, { n: "upload" }, void 0, !1, void 0, this),
                  i(
                    "div",
                    { class: "bold mt8", children: a },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                  i(
                    "div",
                    {
                      class: "small muted",
                      children: "drag the files here or tap to choose",
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function _a({ user: p }) {
  let a = u(),
    { data: o, loading: r, reload: n, error: readError } = B("/api/home"),
    [v, c] = Z("");
  if (!o) return i(T, { read: { error: readError, reload: n } }, void 0, !1, void 0, this);
  let d = o.imports.files || {},
    h = o.plan,
    l = o.issue,
    f = async (b) => {
      if (!b.length) return;
      let w = 0;
      for (let J of b) {
        c(`Reading ${J.name}...`);
        let e = await zi("/api/import", J);
        if (e.ok) {
          if (e.kind === "P" || e.kind === "J") w++;
          a(
            e.kind === "G"
              ? `Greige stock: ${e.name}${e.sheet ? ` (sheet ${e.sheet})` : ""} - ${P(e.items)} items${e.erpNames ? `, ${P(e.erpNames)} with ERP name` : ""}${e.released ? `, ${e.released} line(s) on hold released` : ""}`
              : e.kind === "W"
                ? `Jobwork list: ${e.name} - ${P(e.items)} lines (planned)`
                : `${e.label}: ${e.name} - ${P(e.rows)} rows${e.reportDate ? " (report " + di(e.reportDate) + ")" : ""}`,
            "ok",
          );
          if (e.warning) a(e.warning, "err", 14000);
        } else a(e.error, "err", 8000);
      }
      if (w) await t("Planning with the new files...");
      else C();
      c(""), n();
    },
    t = async (b = "Planning...") => {
      c(b);
      let w = await L("/api/plan/run", { reason: "run" });
      if ((c(""), w.ok))
        a(
          `Plan ready: ${P(w.summary.lots)} lots on ${w.summary.days} days, from ${I(w.info.sPlanStart, "ddd dd-mmm")}`,
          "ok",
        );
      else a(w.error, "err", 1e4);
      C();
    },
    g = [];
  if (o.cloud)
    g.push([
      "crit",
      `The planner folder is inside ${o.cloud} - syncing can damage the data. Stop the planner and move the folder out (Windows: C:\\, Mac: your home folder).`,
      "#/system",
    ]);
  if (o.planError) g.push(["crit", o.planError, null]);
  if (o.nath?.ordersFrom === "upload") {
    const action=o.nath.readiness?.nextAction;
    if(action&&!["issue","generate"].includes(action.kind)){
      const route=action.kind==="opening"?"/imports/job-cards-opening":action.kind==="stock"?"/imports/greige-stock-u2":action.kind==="closing"?"#/closings":"#/nath";
      g.push(["warn",action.message,route]);
    }
  }
  for (let b of o.imports.warnings || []) g.push(["warn", b, null]);
  if (o.nath && o.nath.ordersFrom !== "upload") {
    for (let b of (o.nath.orders && o.nath.orders.warnings) || []) g.push(["warn", b, "#/nath"]);
    if (o.nath.newer && o.nath.newer.length && p.role === "planner")
      g.push(["info", `NathColor has newer data (${o.nath.newer.join(", ")}) - Re-plan takes it`, "#/nath"]);
  }
  if (o.holdRequests)
    g.push([
      "warn",
      `${o.holdRequests} hold request${o.holdRequests > 1 ? "s" : ""} from merchandisers`,
      "#/holds",
    ]);
  if (h) {
    let b = h.info;
    if (b.notUpd)
      g.push([
        "crit",
        `${b.notUpd} tracker ${b.notUpd === 1 ? "row" : "rows"} NOT UPDATED by the dye house (${b.notUpdDays}) - back in the plan`,
        "#/closings",
      ]);
    if (b.mcNoLot)
      g.push([
        "warn",
        `${b.mcNoLot} ${b.mcNoLot === 1 ? "row" : "rows"} closed in the last 7 days ${b.mcNoLot === 1 ? "has" : "have"} no manual lot no. - add it in the tracker`,
        "#/tracker",
      ]);
    if (b.mcWarn)
      g.push([
        "warn",
        `Machine no. ${b.mcWarn} is entered twice - rename one`,
        "#/machines",
      ]);
    if (b.downInfo)
      g.push(["info", `Machines down: ${b.downInfo}`, "#/machines"]);
    if (b.autoReleased && b.autoReleased.length)
      g.push([
        "info",
        `${b.autoReleased.length} hold(s) released by themselves (release date reached, or an old greige stock-report hold)`,
        "#/holds",
      ]);
    if (b.greigeHolds)
      g.push([
        "info",
        `${b.greigeHolds} order line(s) put on hold: greige not ready`,
        "#/holds",
      ]);
    if (!b.jcLoaded && !(o.nath?.ordersFrom === "upload" && ["capacity","tracker"].includes(b.openingMode)))
      g.push([
        "warn",
        "Open jobcard report not imported - open lots are not in the plan",
        null,
      ]);
  }
  for (let b of o.closings.days || [])
    if (b.open > 0 && ii() > b.graceEnd)
      g.push([
        "crit",
        `${I(b.day, "ddd dd-mmm")}: ${b.open} tracker rows still open after the grace day`,
        "#/closings/" + b.day,
      ]);
  for (let b of o.stages || []) {
    let w = b.counts.lots - b.counts.made - b.counts.short,
      J = b.counts.lab - b.counts.labOk - b.counts.labNot;
    if (w > 0 && ii() >= b.greigeBy && b.day >= ii())
      g.push([
        ii() > b.greigeBy ? "crit" : "warn",
        `${I(b.day, "ddd dd-mmm")}: ${w} greige lot${w > 1 ? "s" : ""} not made yet (due ${I(b.greigeBy, "ddd dd-mmm")})`,
        "#/greige/make/" + b.day,
      ]);
    if (b.counts.short > 0 && b.day >= ii())
      g.push([
        "warn",
        `${I(b.day, "ddd dd-mmm")}: ${b.counts.short} lot${b.counts.short > 1 ? "s" : ""} greige short at lot making - lines on hold`,
        "#/greige/short",
      ]);
    if (J > 0 && ii() >= b.labBy && b.day >= ii())
      g.push([
        ii() > b.labBy ? "crit" : "warn",
        `${I(b.day, "ddd dd-mmm")}: ${J} lab dip${J > 1 ? "s" : ""} not done (due ${I(b.labBy, "ddd dd-mmm")})`,
        "#/labdip/" + b.day,
      ]);
    if (b.counts.labNot > 0 && b.day >= ii())
      g.push([
        "warn",
        `${I(b.day, "ddd dd-mmm")}: ${b.counts.labNot} lab dip${b.counts.labNot > 1 ? "s" : ""} NOT OK`,
        "#/labdip/" + b.day,
      ]);
  }
  if (o.redyeOpen)
    g.push([
      "info",
      `${o.redyeOpen} re-dye lot${o.redyeOpen > 1 ? "s" : ""} (rejection / metres short) - planned first`,
      "#/redye",
    ]);
  if (o.carriesPending)
    g.push([
      "info",
      `${o.carriesPending} lot${o.carriesPending > 1 ? "s" : ""} not dyed on their day - carried to the next plan day with the same lot ref`,
      "#/lots",
    ]);
  if (o.finishingReady)
    g.push([
      "info",
      `${o.finishingReady} dyed lot${o.finishingReady > 1 ? "s" : ""} ready for finishing`,
      "#/finishing",
    ]);
  if (o.nath && o.nath.ordersFrom!=="upload" && o.nath.readiness?.stockError)
    g.push(["warn", o.nath.readiness.stockError, "/imports/greige-stock-u2"]);
  else if (!o.nath && !o.greigeReport)
    g.push(["info", "Import a greige stock report.", "#/greige/stock"]);
  let m = d.P && d.J && Math.floor(d.P.imported_at) === ii();
  if (o.nath?.ordersFrom === "upload") {
    const ready=o.nath.readiness||{};
    m=Boolean(ready.productionReady);
  } else if (o.nath && o.nath.ordersFrom !== "upload") {
    const counts = o.nath.orders?.counts;
    m = Boolean(m && counts && Number(counts.lines) > 0 && !(o.nath.orders?.warnings || []).length);
  }
  return i(
    "div",
    {
      children: [
        i(
          "div",
          {
            class: "row wrap mb16",
            style: { alignItems: "baseline" },
            children: [
              i(
                "h2",
                {
                  style: { fontSize: "20px" },
                  children: [Vr(), ", ", p.name.split(" ")[0]],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "span",
                { class: "muted", children: I(o.today, "dddd d mmmm") },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "grid g4",
            children: [
              i(
                "div",
                {
                  class: `card step ${m ? "done" : ""}`,
                  children: [
                    i(
                      "div",
                      {
                        class: "row",
                        children: [
                          i(
                            "span",
                            {
                              class: "n",
                              children: m
                                ? i(
                                    F,
                                    { n: "check", size: 16 },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  )
                                : "1",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            { class: "ttl", children: o.nath && o.nath.ordersFrom !== "upload" ? "Orders from NathColor" : "Planning data" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      {
                        class: "st",
                        children: [
                          d.P
                            ? i(
                                "div",
                                {
                                  children: [
                                    i(
                                      "b",
                                      { children: "Pendency" },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    ": ",
                                    d.P.name,
                                    " ",
                                    i(
                                      "span",
                                      {
                                        class: "muted",
                                        children: ["- ", hi(d.P.imported_at)],
                                      },
                                      void 0,
                                      !0,
                                      void 0,
                                      this,
                                    ),
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              )
                            : i(
                                "div",
                                {
                                  class: "muted",
                                  children: "Pendency: not imported",
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                          d.J && !["capacity","tracker"].includes(o.nath?.readiness?.openingMode)
                            ? i(
                                "div",
                                {
                                  children: [
                                    i(
                                      "b",
                                      { children: "Jobcards" },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    ": ",
                                    d.J.name,
                                    " ",
                                    i(
                                      "span",
                                      {
                                        class: "muted",
                                        children: ["- ", hi(d.J.imported_at)],
                                      },
                                      void 0,
                                      !0,
                                      void 0,
                                      this,
                                    ),
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              )
                            : i(
                                "div",
                                {
                                  class: "muted",
                                  children: o.nath?.readiness?.openingMode === "capacity" ? "Production capacity: supervisor approved" : o.nath?.readiness?.openingMode === "tracker" ? "Production load: tracker reconciled" : o.nath?.openingImport?.committed ? (o.nath.readiness?.openingDetail ? "Open Job Cards: imported · reconciliation needed" : "Open Job Cards: saved · sync on Generate") : "Open Job Cards: import required",
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    (d.G || d.W) &&
                      i(
                        "div",
                        {
                          class: "small muted",
                          children: [
                            d.G
                              ? i(
                                  X,
                                  {
                                    children: [
                                      "Greige stock ",
                                      hi(d.G.imported_at),
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                )
                              : null,
                            d.G && d.W ? " - " : "",
                            d.W
                              ? i(
                                  X,
                                  {
                                    children: [
                                      "Jobwork list ",
                                      hi(d.W.imported_at),
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                )
                              : null,
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                    (o.nath ? i("a", {class:"btn ghost",href:"#/nath",children:"Update planning data"}) : i(
                      Ii,
                      {
                        label: "Order Pendency + Open Job Cards", accept: ".html,.htm,.xls,.xlsx,.xlsm",
                        onFiles: f,
                        busy: v,
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    )),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: `card step ${h && !o.stale ? "done" : ""}`,
                  children: [
                    i(
                      "div",
                      {
                        class: "row",
                        children: [
                          i(
                            "span",
                            {
                              class: "n",
                              children:
                                h && !o.stale
                                  ? i(
                                      F,
                                      { n: "check", size: 16 },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    )
                                  : "2",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            { class: "ttl", children: "Plan" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    h
                      ? i(
                          "div",
                          {
                            class: "st",
                            children: [
                              i(
                                "div",
                                {
                                  children: [
                                    "From ",
                                    i(
                                      "b",
                                      {
                                        children: I(
                                          h.info.sPlanStart,
                                          "ddd dd-mmm",
                                        ),
                                      },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    ": ",
                                    P(h.summary.lots),
                                    " lots on ",
                                    h.summary.days,
                                    " days",
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                              i(
                                "div",
                                {
                                  children: [
                                    P(h.summary.planned),
                                    " lines planned - ",
                                    R(h.summary.kgPlan),
                                    " kg",
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                              i(
                                "div",
                                {
                                  class: "muted small",
                                  children: [
                                    "Updated ",
                                    hi(h.at),
                                    " by ",
                                    h.by,
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                            ],
                          },
                          void 0,
                          !0,
                          void 0,
                          this,
                        )
                      : i(
                          "div",
                          {
                            class: "st muted",
                            children: o.nath?.readiness?.forecast ? "Draft available from saved Pendency. Production plan is not released yet." : "Upload Order Pendency to start planning.",
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                    o.stale &&
                      h &&
                      i(
                        M,
                        {
                          kind: "warn",
                          children: "Changes since the last plan",
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    i(
                      "div",
                      {
                        class: "act",
                        children: [
                          i(
                            U,
                            {
                              icon: "refresh",
                              onClick: () => o.nath?.ordersFrom === "upload" ? ci("/nath") : t(),
                              disabled: !!v || (!o.nath && !d.P),
                              children: o.nath?.ordersFrom === "upload" ? "Open planning" : "Re-plan",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            U,
                            {
                              icon: "grid",
                              onClick: () => ci(h?"/machine":"/machine/draft"),
                              disabled: !h&&!o.nath?.readiness?.forecast,
                              children: h?"Machine plan":"View draft",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: `card step ${l && l.issued ? "done" : ""}`,
                  children: [
                    i(
                      "div",
                      {
                        class: "row",
                        children: [
                          i(
                            "span",
                            { class: "n", children: "3" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              class: "ttl",
                              children: [
                                "Issue ",
                                l && l.leadDays
                                  ? `(${l.leadDays} days ahead)`
                                  : "next day",
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    l
                      ? i(
                          "div",
                          {
                            class: "st",
                            children: [
                              i(
                                "div",
                                {
                                  children: [
                                    i(
                                      "b",
                                      { children: I(l.day, "dddd dd-mmm") },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    ": ",
                                    l.lots,
                                    " lots, ",
                                    R(l.kg),
                                    " kg",
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                              l.greigeBy
                                ? i(
                                    "div",
                                    {
                                      class: "small",
                                      children: [
                                        "Lots made by ",
                                        I(l.greigeBy, "ddd dd-mmm"),
                                        ", lab dip by ",
                                        I(l.labBy, "ddd dd-mmm"),
                                      ],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  )
                                : null,
                              i(
                                "div",
                                {
                                  class: "small mt8",
                                  children: [
                                    "All ",
                                    l.lots,
                                    " lots go to the greige store",
                                    l.nMade
                                      ? ` (${l.nMade} made already - open jobcards)`
                                      : "",
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                              l.nShort > 0 &&
                                i(
                                  "div",
                                  {
                                    class: "small",
                                    style: { color: "var(--warn-text)" },
                                    children: [
                                      l.nShort,
                                      " may be short in the stock report",
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                              i(
                                "div",
                                {
                                  class: "small muted",
                                  children: [
                                    "Lab dip needed: ",
                                    l.nLab,
                                    " lots",
                                    l.lastIssued
                                      ? ` - last issued ${I(l.lastIssued.day, "ddd dd-mmm")}`
                                      : "",
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                            ],
                          },
                          void 0,
                          !0,
                          void 0,
                          this,
                        )
                      : i(
                          "div",
                          { class: "st muted", children: o.nath?.readiness?.forecast ? "Draft only. Resolve production items in Planning Data, then Generate / Re-plan." : "Upload Pendency and generate a plan." },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                    i(
                      "div",
                      {
                        class: "act",
                        children: i(
                          U,
                          {
                            kind: "primary",
                            icon: "issue",
                            onClick: () => ci("/issue"),
                            disabled: !l || (o.nath?.ordersFrom === "upload" && !o.nath.readiness?.issueReady),
                            children: "Open issue",
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "card step",
                  children: [
                    i(
                      "div",
                      {
                        class: "row",
                        children: [
                          i(
                            "span",
                            { class: "n", children: "4" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            { class: "ttl", children: "Dye-house closing" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      {
                        class: "st col gap4",
                        children: [
                          (o.closings.days || [])
                            .slice(0, 3)
                            .map((b) =>
                              i(
                                "a",
                                {
                                  href: "#/closings/" + b.day,
                                  class: "row",
                                  style: { color: "inherit" },
                                  children: [
                                    i(
                                      "span",
                                      {
                                        class: "nowrap",
                                        style: { width: "86px" },
                                        children: I(b.day, "ddd dd-mmm"),
                                      },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    i(
                                      ki,
                                      {
                                        v: b.rows
                                          ? (b.rows - b.open) / b.rows
                                          : 0,
                                        kind:
                                          b.open === 0
                                            ? "good"
                                            : ii() > b.graceEnd
                                              ? "crit"
                                              : "",
                                      },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    i(
                                      "span",
                                      {
                                        class: "small num nowrap",
                                        children: [
                                          b.rows - b.open,
                                          "/",
                                          b.rows,
                                        ],
                                      },
                                      void 0,
                                      !0,
                                      void 0,
                                      this,
                                    ),
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                            ),
                          !(o.closings.days || []).length &&
                            i(
                              "div",
                              {
                                class: "muted",
                                children: "Nothing issued yet.",
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          o.closings.last &&
                            i(
                              "div",
                              {
                                class: "small muted",
                                children: [
                                  "Last sent ",
                                  hi(o.closings.last.at),
                                  " by ",
                                  o.closings.last.by,
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      {
                        class: "act",
                        children: [
                          i(
                            U,
                            {
                              icon: "closing",
                              onClick: () => ci("/closings"),
                              children: "Closings",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            U,
                            {
                              icon: "tracker",
                              onClick: () => ci("/tracker"),
                              children: "Tracker",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        (o.stages || []).length > 0 &&
          i(Dr, { days: o.stages }, void 0, !1, void 0, this),
        i(
          "div",
          {
            class: "grid g2 mt16",
            children: [
              i(
                "div",
                {
                  class: "card",
                  children: [
                    i(
                      "div",
                      {
                        class: "hd",
                        children: [
                          i(
                            "h3",
                            { children: "Needs attention" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "span",
                            { class: "badge", children: g.length },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      {
                        class: "bd",
                        children:
                          g.length === 0
                            ? i(
                                "div",
                                { class: "muted", children: "All clear." },
                                void 0,
                                !1,
                                void 0,
                                this,
                              )
                            : i(
                                "div",
                                {
                                  class: "alert-list",
                                  children: g.map(([b, w, J]) =>
                                    i(
                                      "div",
                                      {
                                        class: "alert-item",
                                        children: [
                                          i(
                                            "span",
                                            {
                                              class: "dot",
                                              style: {
                                                background:
                                                  b === "crit"
                                                    ? "var(--crit)"
                                                    : b === "warn"
                                                      ? "var(--warn)"
                                                      : "var(--info)",
                                              },
                                            },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "div",
                                            { class: "grow", children: w },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          J &&
                                            i(
                                              "a",
                                              {
                                                href: J,
                                                class: "btn sm ghost",
                                                children: [
                                                  "Open ",
                                                  i(
                                                    F,
                                                    { n: "arrow" },
                                                    void 0,
                                                    !1,
                                                    void 0,
                                                    this,
                                                  ),
                                                ],
                                              },
                                              void 0,
                                              !0,
                                              void 0,
                                              this,
                                            ),
                                        ],
                                      },
                                      void 0,
                                      !0,
                                      void 0,
                                      this,
                                    ),
                                  ),
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "card",
                  children: [
                    i(
                      "div",
                      {
                        class: "hd",
                        children: [
                          i(
                            "h3",
                            { children: "Plan summary" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          h &&
                            i(
                              "span",
                              { class: "small muted", children: h.info.stamp },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      {
                        class: "bd",
                        children: h
                          ? i(
                              jr,
                              { s: h.summary, i: h.info, holdsOn: o.holdsOn },
                              void 0,
                              !1,
                              void 0,
                              this,
                            )
                          : i(
                              "div",
                              { class: "col gap8", children: o.nath?.readiness?.forecast ? [i("div",{class:"muted",children:"A draft plan is available. Generate the production plan before issuing lots."}),i("a",{class:"btn outline small",href:"#/machine/draft",children:"View draft quantities"})] : "No Pendency saved yet." },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function Dr({ days: p }) {
  let a = ii(),
    o = (n, v, c, d, h) =>
      i(
        "a",
        {
          href: d,
          class: "stagecell",
          style: { color: "inherit" },
          children: [
            i(
              ki,
              {
                v: v ? n / v : 0,
                kind: v && n === v && !c ? "good" : h ? "crit" : "",
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            i(
              "span",
              { class: "small num nowrap", children: v ? `${n}/${v}` : "-" },
              void 0,
              !1,
              void 0,
              this,
            ),
            c > 0 &&
              i(
                "span",
                { class: "badge crit", children: c },
                void 0,
                !1,
                void 0,
                this,
              ),
          ],
        },
        void 0,
        !0,
        void 0,
        this,
      ),
    r = [...p].sort((n, v) => n.day - v.day);
  return i(
    "div",
    {
      class: "card mt16",
      children: [
        i(
          "div",
          {
            class: "hd",
            children: [
              i(
                "div",
                {
                  class: "grow",
                  children: [
                    i(
                      "h3",
                      { children: "Issued days - stages" },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      {
                        class: "small muted",
                        children:
                          "Lot making (greige + manual lot no.) - lab dip - dyeing - finishing. Red = not OK / greige short / not done.",
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "a",
                {
                  class: "btn sm ghost",
                  href: "#/live",
                  children: [
                    i(F, { n: "tv" }, void 0, !1, void 0, this),
                    "Live board",
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "bd",
            children: i(
              "div",
              {
                class: "tablewrap",
                children: i(
                  "table",
                  {
                    class: "t stagetable",
                    children: [
                      i(
                        "thead",
                        {
                          children: i(
                            "tr",
                            {
                              children: [
                                i(
                                  "th",
                                  { children: "Dyeing day" },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "th",
                                  { children: "Lot making" },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "th",
                                  { children: "Lab dip" },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "th",
                                  { children: "Dyed" },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "th",
                                  { children: "Finished" },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      i(
                        "tbody",
                        {
                          children: r.map((n) => {
                            let v = n.counts;
                            return i(
                              "tr",
                              {
                                children: [
                                  i(
                                    "td",
                                    {
                                      class: "nowrap",
                                      children: [
                                        i(
                                          "b",
                                          { children: I(n.day, "ddd dd-mmm") },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        n.day === a
                                          ? i(
                                              M,
                                              {
                                                kind: "info",
                                                children: "today",
                                              },
                                              void 0,
                                              !1,
                                              void 0,
                                              this,
                                            )
                                          : null,
                                      ],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                                  i(
                                    "td",
                                    {
                                      children: o(
                                        v.made,
                                        v.lots,
                                        v.short,
                                        "#/greige/make/" + n.day,
                                        a > n.greigeBy &&
                                          v.made + v.short < v.lots,
                                      ),
                                    },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                  i(
                                    "td",
                                    {
                                      children: o(
                                        v.labOk,
                                        v.lab,
                                        v.labNot,
                                        "#/labdip/" + n.day,
                                        a > n.labBy &&
                                          v.labOk + v.labNot < v.lab,
                                      ),
                                    },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                  i(
                                    "td",
                                    {
                                      children: o(
                                        v.dyed,
                                        v.lots,
                                        v.notDone,
                                        "#/closings/" + n.day,
                                        a > n.day &&
                                          v.dyed + v.notDone < v.lots,
                                      ),
                                    },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                  i(
                                    "td",
                                    {
                                      children: o(
                                        v.finished,
                                        v.dyed,
                                        0,
                                        "#/finishing",
                                        !1,
                                      ),
                                    },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            );
                          }),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function jr({ s: p, i: a, holdsOn: o }) {
  let r = [
    ["ERP lines read", `${P(p.rows)} (${P(p.scope)} in dyeing scope)`],
    ["Lines to plan", `${P(p.elig)} - ${R(p.kgPlan)} kg`],
    [
      "Lots",
      `${P(p.lots)} on ${p.days} plan days` +
        (p.backerLots ? ` (incl. ${p.backerLots} backer lots)` : ""),
    ],
    [
      "Planned",
      `${P(p.planned)} lines` +
        (p.issued ? ` - ${P(p.issued)} fully in the issued plan` : ""),
    ],
    [
      "Fabric req. date",
      `${P(p.overdue)} passed - ${P(p.late)} dyed after the date`,
    ],
    [
      "Not planned",
      `${P(p.notPlanned)} (on hold ${P(p.hold)}; hold list ${o})`,
    ],
    ["Small lots", `${P(p.small)} below the min machine load`],
    [
      ["capacity","tracker"].includes(a.openingMode) ? "Existing production" : "Open lots (jobcards)",
      ["capacity","tracker"].includes(a.openingMode) ? "Managed by " + (a.openingMode === "capacity" ? "approved capacity and tracker" : "verified tracker") : `${P(p.openLines)} lines, ${R(p.openKg)} kg` +
        (p.lotOpenNoReport
          ? ` - ${p.lotOpenNoReport} lot open but not in the report`
          : ""),
    ],
    ["Machine capacity", `${P(a.totSlots)} lots/day (${P(a.kgCapDay)} kg)`],
    ["Planning source", a.openingMode === "capacity" ? "Full Pendency · approved free capacity" : a.openingMode === "tracker" ? "Full Pendency · verified tracker" : a.jcNote],
  ];
  return i(
    "div",
    {
      class: "kvs",
      children: r.map(([n, v]) =>
        i(
          X,
          {
            children: [
              i("div", { class: "k", children: n }, void 0, !1, void 0, this),
              i("div", { children: v }, void 0, !1, void 0, this),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
var Er = { CUST: "crit", INT: "warn", SHORT: "info" },
  io = [
    { key: "CUST", label: "Customer rejection" },
    { key: "INT", label: "Re-dye (internal)" },
    { key: "SHORT", label: "Metres short" },
  ];
// An order finished short: nothing is dyed again until planning decides.
function ShortageDecisions({ list, canEdit, onChanged }) {
  const toast=u(),[notes,setNotes]=Z({}),[busy,setBusy]=Z("");
  if(!list?.length)return null;
  const decide=async(row,action)=>{
    const note=(notes[row.oid]||"").trim();
    if(!note)return toast("Enter who decided this and why.","err",7000);
    setBusy(row.oid);
    const r=await L("/api/redye/shortage",{oid:row.oid,rev:row.rev,action,note});
    setBusy("");
    if(!r.ok)toast(r.error||"Could not save the decision.","err",9000);
    else toast(action==="redye"?(r.planError?"Re-dye approved. The plan could not be updated: "+r.planError:"Re-dye approved and added to the plan."):"Shortage accepted.",r.planError?"warn":"ok",8000);
    onChanged();
  };
  return i("section",{class:"card pad mb12 col gap8","aria-label":"Finishing shortages to decide",children:[
    i("h3",{children:`${list.length} order${list.length===1?"":"s"} finished short`}),
    i("p",{class:"small muted",children:"Check the other lots of the order before you approve a re-dye."}),
    i("div",{class:"tablewrap",children:i("table",{class:"t",children:[
      i("thead",{children:i("tr",{children:["Order","Fabric and colour","Lots finished short","Short","Other lots of the order",canEdit?"Decision":"Status"].map(h=>i("th",{scope:"col",children:h},h))})}),
      i("tbody",{children:list.map(x=>i("tr",{children:[
        i("td",{children:[i("b",{children:x.oid}),i("div",{class:"tiny muted",children:x.cust})]}),
        i("td",{class:"small",children:[x.fabric,i("div",{children:x.colour})]}),
        i("td",{class:"small",children:x.lots.map(l=>i("div",{children:`${l.ref}: ${P(l.finished,1)} of ${P(l.planned,1)} m`},l.day+l.ref+l.tid))}),
        i("td",{class:"nowrap",children:[i("b",{children:P(x.shortMtr,1)+" m"}),i("div",{class:"tiny muted",children:R(x.shortKg)+" kg"})]}),
        i("td",{class:"small",children:x.otherLots.length?x.otherLots.map(l=>i("div",{children:`${l.ref} · ${l.status}`},l.day+l.ref)):"None"}),
        i("td",{children:canEdit?i("div",{class:"col gap4",children:[
          i("input",{class:"input",placeholder:"Decided by / reason","aria-label":"Decision note for order "+x.oid,value:notes[x.oid]||"",disabled:busy===x.oid,onInput:e=>{const v=e.target.value;setNotes(o=>({...o,[x.oid]:v}));}}),
          i("div",{class:"row wrap gap4",children:[i(U,{size:"sm",kind:"primary",disabled:busy===x.oid,onClick:()=>decide(x,"redye"),children:"Approve re-dye"}),i(U,{size:"sm",disabled:busy===x.oid,onClick:()=>decide(x,"accept"),children:"Accept shortage"})]})]})
          :i(M,{kind:"warn",children:"Waiting for planning"})})
      ]},x.oid))})]})})]});
}
function ua({ user: p, route }) {
  const record=route.q.get("record");
  let a = u(),
    o = vi(),
    [r, n] = Z(record?"all":"open"),
    { data: v, reload: c, error: readError } = B(
      record ? "/api/redye?record="+encodeURIComponent(record) : "/api/redye?all=" + (r === "all" || r === "done" ? 1 : 0),
      [r,record],
    ),
    [d, h] = Z(null),
    l = p.role === "planner";
  s(()=>n(record?"all":"open"),[record]);
  if (!v) return i(T, { read: { error: readError, reload: c } }, void 0, !1, void 0, this);
  let f = Object.fromEntries(v.types.map((b) => [b.key, b.label])),
    t = v.rows.filter(
      (b) =>
        (!record||String(b.id)===record) && (r === "all" || b.status === r || (r === "done" && b.status === "cancelled")),
    ),
    g = v.rows.filter((b) => b.status === "open").length,
    m = async (b) => {
      if (
        !(await o({
          title: "Cancel this re-dye?",
          danger: !0,
          yes: "Cancel it",
          text: `${f[b.type]} - ${b.oid || b.ord} ${b.colour}, ${R(b.kg)} kg.
It comes out of the plan.`,
        }))
      )
        return;
      let w = await L("/api/redye/cancel", { id: b.id });
      if (w.ok) a("Cancelled - plan refreshed", "ok");
      else a(w.error, "err");
      c(), C();
    };
  return i(
    "div",
    {
      children: [
        i(ShortageDecisions,{list:v.shortages,canEdit:l,onChanged:()=>{c();C();}}),
        i(
          "div",
          {
            class: "card pad mb12",
            children: i(
              "div",
              {
                class: "row wrap gap16",
                children: [
                  i(
                    "div",
                    {
                      class: "grow",
                      children: [
                        i(
                          "div",
                          {
                            class: "bold",
                            children:
                              "Re-dyes, rejections and metres short are dyed first",
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                        i(
                          "details",
                          {
                            class: "small muted",
                            children: [i("summary",{children:"How re-dye work is queued"}),
                              i("p",{children:"Open requests are planned as individual lots. A finishing shortage waits here until planning approves the re-dye or accepts the shortage. For earlier dyed orders, open the order and record the re-dye or rejection."})],
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      ],
                    },
                    void 0,
                    !0,
                    void 0,
                    this,
                  ),
                  l &&
                    i(
                      U,
                      {
                        kind: "primary",
                        icon: "plus",
                        onClick: () => h({ type: "CUST", uom: "KGS" }),
                        children: "Add re-dye / rejection",
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "toolbar",
            children: [
              record ? i(U,{kind:"outline",onClick:()=>ci("/redye"),children:"All re-dye requests"}) : i(
                pi,
                {
                  value: r,
                  onChange: n,
                  options: [
                    ["open", `Open (${g})`],
                    ["issued", "In an issued day"],
                    ["done", "Done / cancelled"],
                    ["all", "All"],
                  ],
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i("div", { class: "grow" }, void 0, !1, void 0, this),
              i(
                x,
                { href: "/api/export/redye.xlsx", children: "Excel" },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "card",
            children: i(
              j,
              {
                rows: t,
                keyOf: (b) => b.id,
                onRow: l
                  ? (b) =>
                      b.status === "open" &&
                      h({ ...b, origLot: b.orig_lot, order: b.ord })
                  : null,
                empty: i(
                  S,
                  {
                    icon: "repeat",
                    title: r === "open" ? "No open re-dye" : "Nothing here",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
                cols: [
                  {
                    h: "No.",
                    r: (b) =>
                      i(
                        "span",
                        { class: "num muted", children: b.id },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                  },
                  {
                    h: "Type",
                    r: (b) =>
                      i(
                        X,
                        {
                          children: [
                            i(
                              M,
                              {
                                kind: Er[b.type] || "",
                                children: f[b.type] || b.type,
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              "div",
                              {
                                class: "small muted nowrap mt8",
                                children: [gi(b.at), " ", b.by],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                  },
                  {
                    h: "Order ID / customer",
                    cls: "wrap",
                    r: (b) =>
                      i(
                        X,
                        {
                          children: [
                            i(
                              "b",
                              {
                                class: "num",
                                children: b.oid || (b.ord ? "SO " + b.ord : ""),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              "div",
                              { class: "small ink2", children: b.cust },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                  },
                  {
                    h: "Fabric / colour",
                    cls: "wrap",
                    r: (b) =>
                      i(
                        X,
                        {
                          children: [
                            b.fabric,
                            i(
                              "div",
                              { class: "small muted", children: b.colour },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                  },
                  {
                    h: "Kg",
                    n: !0,
                    r: (b) =>
                      i(
                        X,
                        {
                          children: [
                            R(b.kg),
                            b.mtr
                              ? i(
                                  "div",
                                  {
                                    class: "small muted",
                                    children: [P(b.mtr, 1), " m"],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                )
                              : null,
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                  },
                  {
                    h: "Lot no. / reason",
                    cls: "wrap",
                    r: (b) =>
                      i(
                        X,
                        {
                          children: [
                            b.orig_lot &&
                              i(
                                "b",
                                { class: "small", children: b.orig_lot },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            i(
                              "div",
                              { class: "small ink2", children: b.reason },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                  },
                  {
                    h: "Status",
                    r: (b) =>
                      i(
                        "span",
                        {
                          class: "small nowrap",
                          children: [
                            b.where && b.where.held
                              ? i(
                                  M,
                                  {
                                    kind: "warn",
                                    children: "waiting for greige",
                                  },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                )
                              : i(
                                  M,
                                  { children: b.status },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                            b.where && !b.where.held
                              ? i(
                                  "div",
                                  {
                                    class: "muted mt8",
                                    children: [
                                      b.where.issued
                                        ? "Issued "
                                        : b.where.planned
                                          ? "Plan "
                                          : "",
                                      I(b.where.day, "ddd dd-mmm"),
                                      i(
                                        "div",
                                        {
                                          children: [
                                            b.where.ref,
                                            b.where.status
                                              ? " - " + b.where.status
                                              : "",
                                          ],
                                        },
                                        void 0,
                                        !0,
                                        void 0,
                                        this,
                                      ),
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                )
                              : b.status === "open" && !b.where
                                ? i(
                                    "div",
                                    {
                                      class: "muted mt8",
                                      children: "re-plan to place",
                                    },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  )
                                : null,
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                  },
                  {
                    h: "",
                    r: (b) =>
                      l &&
                      b.status === "open" &&
                      i(
                        U,
                        {
                          size: "sm",
                          kind: "ghost",
                          icon: "trash",
                          title: "Cancel",
                          onClick: () => m(b),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                  },
                ],
              },
              void 0,
              !1,
              void 0,
              this,
            ),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        d &&
          i(
            Sp,
            {
              x: d,
              types: v.types,
              onClose: () => h(null),
              onSaved: () => {
                h(null), c();
              },
            },
            void 0,
            !1,
            void 0,
            this,
          ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function Sp({
  x: p,
  types: a = io,
  hint: o,
  lots: r = [],
  onClose: n,
  onSaved: v,
}) {
  let c = u(),
    [requestKey] = Z(() => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, "0")).join("")),
    [d, h] = Z({
      type: "CUST",
      oid: "",
      order: "",
      cust: "",
      brand: "",
      fabric: "",
      colour: "",
      uom: "KGS",
      kg: "",
      mtr: "",
      origLot: "",
      reason: "",
      remarks: "",
      ...p,
    }),
    [l, f] = Z(!1),
    [t, g] = Z(o || ""),
    m = (J, e) => h((k) => ({ ...k, [J]: e })),
    b = async () => {
      let J = String(d.oid || "").trim();
      if (!J) return;
      let e = await L(
          "/api/plan/lines?all=1&limit=20&q=" + encodeURIComponent(J),
        ),
        k =
          (e.rows || []).find(
            ($) => String($.oid).toUpperCase() === J.toUpperCase(),
          ) || (e.rows || []).find(($) => String($.order) === J);
      if (!k) return g("Not in the current ERP pendency - type the details.");
      h(($) => ({
        ...$,
        oid: k.oid || $.oid,
        order: k.order,
        cust: k.cust,
        brand: k.brand,
        fabric: k.fabric,
        colour: k.colour,
        uom: k.uom === "MTR" ? "MTR" : "KGS",
        origLot: $.origLot || String(k.closedLots || "").split(", ")[0] || "",
      })),
        g(
          `Found: ${k.cust} - ${k.colour}` +
            (k.closedLots ? ` - dyed lots ${k.closedLots}` : ""),
        );
    },
    w = async () => {
      f(!0);
      let J = await L("/api/redye/save", { ...d, id: p.id, requestKey });
      if ((f(!1), J.ok))
        c("Saved - planned first on the next plan day (Re-dye list).", "ok"),
          C(),
          v();
      else c(J.error, "err");
    };
  return i(
    wi,
    {
      title: p.id ? `Re-dye no. ${p.id}` : "Add rejection / re-dye",
      onClose: n,
      footer: i(
        X,
        {
          children: [
            i(U, { onClick: n, children: "Cancel" }, void 0, !1, void 0, this),
            i(
              U,
              {
                kind: "primary",
                onClick: w,
                disabled: l,
                children: l ? "Saving..." : "Save",
              },
              void 0,
              !1,
              void 0,
              this,
            ),
          ],
        },
        void 0,
        !0,
        void 0,
        this,
      ),
      children: i(
        "div",
        {
          class: "col gap12",
          children: [
            i(
              N,
              {
                label: "Type",
                children: i(
                  pi,
                  {
                    value: d.type,
                    onChange: (J) => m("type", J),
                    options: a.map((J) => [J.key, J.label]),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            i(
              N,
              {
                label: "Order ID",
                hint: "Fills customer, fabric and colour from the ERP pendency",
                children: [
                  i(
                    "div",
                    {
                      class: "row",
                      children: [
                        i(
                          "input",
                          {
                            class: "input grow",
                            value: d.oid,
                            onInput: (J) => m("oid", J.target.value),
                            onBlur: b,
                            onKeyDown: (J) => J.key === "Enter" && b(),
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                        i(
                          U,
                          { icon: "search", onClick: b, children: "Find" },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      ],
                    },
                    void 0,
                    !0,
                    void 0,
                    this,
                  ),
                  t &&
                    i(
                      "div",
                      { class: "small ink2 mt8", children: t },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
            i(
              "div",
              {
                class: "grid g2",
                children: [
                  i(
                    N,
                    {
                      label: "Customer",
                      children: i(
                        "input",
                        {
                          class: "input",
                          value: d.cust,
                          onInput: (J) => m("cust", J.target.value),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                  i(
                    N,
                    {
                      label: "Order no.",
                      children: i(
                        "input",
                        {
                          class: "input",
                          value: d.order,
                          onInput: (J) => m("order", J.target.value),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
            i(
              N,
              {
                label: "Fabric / article",
                children: i(
                  "input",
                  {
                    class: "input",
                    value: d.fabric,
                    onInput: (J) => m("fabric", J.target.value),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            i(
              N,
              {
                label: "Colour",
                children: i(
                  "input",
                  {
                    class: "input",
                    value: d.colour,
                    onInput: (J) => m("colour", J.target.value),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            i(
              "div",
              {
                class: "grid g2",
                children: [
                  i(
                    N,
                    {
                      label: "Kg to dye",
                      children: i(
                        "input",
                        {
                          class: "input",
                          inputMode: "decimal",
                          value: d.kg,
                          onInput: (J) =>
                            m("kg", J.target.value.replace(/[^\d.]/g, "")),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                  i(
                    N,
                    {
                      label: "Metres (optional)",
                      children: i(
                        "input",
                        {
                          class: "input",
                          inputMode: "decimal",
                          value: d.mtr ?? "",
                          onInput: (J) =>
                            m("mtr", J.target.value.replace(/[^\d.]/g, "")),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
            i(
              N,
              {
                label: "Original lot no.",
                hint: "The lot that was rejected",
                children: [
                  i(
                    "input",
                    {
                      class: "input",
                      value: d.origLot,
                      onInput: (J) => m("origLot", J.target.value),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                  r.length > 1 &&
                    i(
                      "div",
                      {
                        class: "row wrap gap4 mt8",
                        children: r.map((J) =>
                          i(
                            "button",
                            {
                              type: "button",
                              class: `chip ${d.origLot === J ? "on" : ""}`,
                              onClick: () => m("origLot", J),
                              children: J,
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
            i(
              N,
              {
                label: "Reason",
                children: i(
                  "input",
                  {
                    class: "input",
                    value: d.reason,
                    onInput: (J) => m("reason", J.target.value),
                    placeholder: "e.g. shade off, patchy, stains",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            i(
              N,
              {
                label: "Remarks",
                children: i(
                  "input",
                  {
                    class: "input",
                    value: d.remarks,
                    onInput: (J) => m("remarks", J.target.value),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            i(
              V,
              {
                kind: "info",
                children: [
                  d.type === "SHORT"
                    ? "Metres short: a new greige lot - the greige store opens it like a normal lot."
                    : "Re-dye / rejection: the dyed fabric is in hand (same lot no.), so the greige store has nothing to open.",
                  " The lot needs a lab dip unless the colour is white or black.",
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
          ],
        },
        void 0,
        !0,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
var pp = [
  "Buyer / customer hold",
  "Greige not ready",
  "Lab dip / shade",
  "Payment / credit hold",
  "Quality issue",
  "Other",
];
function orderHoldMessage(result,action) {
  const summary=result.n+(action==='hold'?' orders placed on hold.':' orders released.');
  const skipped=(result.skipped||[]).map(row=>row.id+' · '+row.reason).join(' ');
  return [summary, skipped, result.planError].filter(Boolean).join(' ');
}
// Hold Order Lines: every line of the lot is listed with its details; tick one, several or all.
function HoldLinePicker({ ids, picked, setPicked }) {
  const details = B(ids.length > 1 ? "/api/plan/lines?" + new URLSearchParams([["limit", "500"], ["all", "1"], ...ids.map((id) => ["oid", id])]) : null, [ids.join(",")], { live: false });
  const byId = new Map((details.data?.rows || []).map((x) => [String(x.oid || "SO " + x.order).toUpperCase(), x]));
  const toggle = (id, on) => setPicked((old) => on ? [...new Set([...old, id])] : old.filter((x) => x !== id));
  // A line that cannot be held (already on hold, closed by the customer...) is shown with its reason and never selected.
  const blocked = (id) => byId.get(String(id).toUpperCase())?.holdEligibility?.hold || "";
  s(() => { if (details.data) setPicked((old) => old.filter((id) => !blocked(id))); }, [details.data]);
  return i("fieldset", { class: "col gap4", children: [
    i("legend", { class: "small", children: [i("b", { children: picked.length + " of " + ids.length + " order lines selected" }), " ",
      i(U, { size: "sm", kind: "ghost", onClick: () => setPicked(ids.filter((id) => !blocked(id))), children: "All" }),
      i(U, { size: "sm", kind: "ghost", onClick: () => setPicked([]), children: "None" })] }),
    i("div", { class: "col gap4", style: { maxHeight: 260, overflow: "auto" }, children: ids.map((id) => {
      const x = byId.get(String(id).toUpperCase());
      return i("label", { key: id, class: "row gap8 small", children: [
        i("input", { type: "checkbox", checked: picked.includes(id), disabled: !!blocked(id), onChange: (e) => toggle(id, e.target.checked) }),
        i("span", { children: [i("b", { children: id }), x ? " · " + [x.cust, x.fabric, x.colour, Number(x.pendKg) > 0 ? P(x.pendKg) + " KG" : "", x.status].filter(Boolean).join(" · ") : "",
          blocked(id) && i("span", { class: "muted", children: " · " + blocked(id) })] }),
      ] });
    }) }),
  ] });
}
function Hi({ ids: all, onClose: a, onDone: o, request: r }) {
  let [p, setPicked] = Z(all),
    n = u(),
    [v, c] = Z(pp[0]),
    [d, h] = Z(""),
    [l, f] = Z(""),
    [t, g] = Z(""),
    [m, b] = Z(!1);
  return i(
    Xi,
    {
      title: r ? "Ask the planner to hold" : "Put on hold",
      onClose: a,
      footer: i(
        X,
        {
          children: [
            i(U, { onClick: a, children: "Cancel" }, void 0, !1, void 0, this),
            i(
              U,
              {
                kind: "primary",
                onClick: async () => {
                  b(!0);
                  let J = v === "Other" && d.trim() ? d.trim() : v,
                    e = r
                      ? await L("/api/holdreq", { ids: p, why: J, note: t })
                      : await L("/api/holds/hold", {
                          ids: p,
                          why: J,
                          release: li(l),
                          note: t,
                        });
                  if ((b(!1), e.ok))
                    n(
                      r
                        ? `Hold request sent to the planner (${e.n} line${e.n > 1 ? "s" : ""}).`
                        : orderHoldMessage(e,"hold"),
                      "ok",
                    ),
                      C(),
                      o && o(),
                      a();
                  else n(e.error, "err");
                },
                disabled: m || !p.length,
                children: m ? "Saving..." : r ? "Send request" : p.length < all.length ? "Hold " + p.length + " of " + all.length : "Hold",
              },
              void 0,
              !1,
              void 0,
              this,
            ),
          ],
        },
        void 0,
        !0,
        void 0,
        this,
      ),
      children: i(
        "div",
        {
          class: "col gap12",
          children: [
            all.length > 1 ? i(HoldLinePicker, { ids: all, picked: p, setPicked }) : i(
              "div",
              {
                class: "ink2",
                children: [
                  p.length,
                  " order line",
                  p.length > 1 ? "s" : "",
                  ": ",
                  i(
                    "span",
                    {
                      class: "small",
                      children: [
                        p.slice(0, 12).join(", "),
                        p.length > 12 ? ` ... (+${p.length - 12})` : "",
                      ],
                    },
                    void 0,
                    !0,
                    void 0,
                    this,
                  ),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
            !r && i("p",{class:"small muted",children:"If an order shares a prepared physical lot, the entire lot waits until the held order is released. Other orders’ independent demand is not held."}),
            i(
              N,
              {
                label: "Why on hold?",
                children: i(
                  "div",
                  {
                    class: "chips",
                    style: { flexWrap: "wrap" },
                    children: pp.map((J) =>
                      i(
                        "button",
                        {
                          type: "button",
                          class: `chip ${v === J ? "on" : ""}`,
                          onClick: () => c(J),
                          children: J,
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    ),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            v === "Other" &&
              i(
                N,
                {
                  label: "Reason",
                  children: i(
                    "input",
                    {
                      class: "input",
                      value: d,
                      onInput: (J) => h(J.target.value),
                      placeholder: "Type the reason",
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            !r &&
              i(
                N,
                {
                  label: "Review date (optional)",
                  hint: "The order stays on hold until manually released.",
                  children: i(
                    "input",
                    {
                      class: "input",
                      type: "date",
                      value: l,
                      onInput: (J) => f(J.target.value),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            i(
              N,
              {
                label: "Note (optional)",
                children: i(
                  "input",
                  {
                    class: "input",
                    value: t,
                    onInput: (J) => g(J.target.value),
                    placeholder: r ? "e.g. buyer asked to stop" : "",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            i(
              V,
              {
                kind: "info",
                children: r
                  ? "The planner gets your request and decides."
                  : "They stay out of the plan on every refresh until you release them.",
              },
              void 0,
              !1,
              void 0,
              this,
            ),
          ],
        },
        void 0,
        !0,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
function Bi({ lotRef: p, user: a, onClose: o, physicalLot }) {
  let [r, n] = Z(null),
    [v, c] = Z(null);
  return (
    s(() => {
      L("/api/plan/lots?limit=5&q=" + encodeURIComponent(p)).then((d) =>
        n((d.rows || []).find((h) => h.ref === p) || (d.rows || [])[0] || !1),
      );
    }, [p]),
    i(
      wi,
      {
        title: p,
        sub: r ? `${r.mc} - batch ${r.batch} - ${I(r.date, "ddd dd-mmm")}` : "",
        onClose: o,
        footer: (()=>{
          const lines = a.role === "planner" && r && !r.isBk && i(U,{kind:"danger",icon:"hold",onClick:()=>c(r.oids),children:"Hold these order lines"});
          // Issued lot: stopping or releasing the physical lot is separate from holding its order requirement.
          const lot = physicalLot && i(MachineHold,{...physicalLot.actions,batch:physicalLot.cell,issuedDay:physicalLot.day,
            release:!!physicalLot.cell.planningHold,refresh:async()=>{await physicalLot.actions.refresh(); o();}});
          return lines || lot ? i("div",{class:"row wrap gap8",children:[lines,lot]}) : null;
        })(),
        children: [
          r === null
            ? i(T, {}, void 0, !1, void 0, this)
            : r === !1
              ? i(
                  "div",
                  {
                    class: "muted",
                    children: "Lot not found in the current plan.",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                )
              : i(
                  "div",
                  {
                    class: "col gap16",
                    children: [
                      r.openingHold && i(V, { kind: "warn", children: ["Held: ", r.openingHold, ". Not issuable until the existing Job Card is reconciled (sync the latest Open Job Cards)."] }),
                      i(
                        "div",
                        {
                          class: "row wrap",
                          children: [
                            i(ri, { name: r.shade }, void 0, !1, void 0, this),
                            i(
                              "b",
                              { children: r.colour },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              "span",
                              {
                                class: "muted",
                                children: [
                                  R(r.kg),
                                  " kg - ",
                                  fi(r.util),
                                  " of the machine",
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                            r.small &&
                              i(
                                M,
                                { kind: "warn", title: r.lowReason || undefined, children: r.lowReason ? "Below minimum load: " + r.lowReason : "Small lot" },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            r.labdip === "NEEDED" &&
                              i(
                                M,
                                { kind: "info", children: "Lab dip needed" },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            i(Ai, { r, short: !0 }, void 0, !1, void 0, this),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                      r.ruleTxt &&
                        i("div", { class: "small rule-lot", children: [i("b", { children: "Rules: " }), r.ruleTxt] }),
                      r.tag &&
                        i(
                          "div",
                          { class: "small ink2", children: r.tag },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      i(
                        Li,
                        {
                          rows: [
                            [
                              "Customer",
                              r.cust + (r.others ? " + " + r.others : ""),
                            ],
                            ["Brand", r.brand],
                            ["Fabric / article", r.fabric],
                            ["Fabric req. by", I(r.req, "ddd dd-mmm-yy")],
                            ["Job Card No.",(r.jobCards||[]).join(", ")],["Manual lot nos.", r.openLots],
                            [
                              "New greige",
                              r.kind === "carry" || r.kind === "redye"
                                ? ""
                                : !((r.greigeKg ?? r.kg) > 0)
                                  ? "none - lot made (open jobcards)"
                                  : (r.greigeKg ?? r.kg) < r.kg - 0.05
                                    ? `${R(r.greigeKg)} of ${R(r.kg)} kg (rest on open jobcards)`
                                    : `${R(r.kg)} kg`,
                            ],
                            [
                              "Shade standard",
                              r.swatch
                                ? i(
                                    Wi,
                                    { text: r.swatch },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  )
                                : "",
                            ],
                            ["Check", r.check],
                            ...(r.wait?.alternative ? [["Alternative", r.wait.alternative]] : []),
                          ],
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      i(
                        "div",
                        {
                          children: [
                            i(
                              "h3",
                              {
                                class: "mb8",
                                children: r.isBk
                                  ? "Backer lot"
                                  : `Order IDs in the lot (${r.oids.length})`,
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            r.isBk
                              ? i(
                                  "div",
                                  { class: "ink2", children: r.ids },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                )
                              : i(
                                  "div",
                                  {
                                    class: "col gap4",
                                    children: r.qty
                                      .split(", ")
                                      .map((d) =>
                                        i(
                                          "div",
                                          {
                                            class: "row small",
                                            children: [
                                              i(
                                                "span",
                                                {
                                                  class: "grow",
                                                  children: d.split(":")[0],
                                                },
                                                void 0,
                                                !1,
                                                void 0,
                                                this,
                                              ),
                                              i(
                                                "span",
                                                {
                                                  class: "num muted",
                                                  children: d
                                                    .split(":")
                                                    .slice(1)
                                                    .join(":"),
                                                },
                                                void 0,
                                                !1,
                                                void 0,
                                                this,
                                              ),
                                            ],
                                          },
                                          void 0,
                                          !0,
                                          void 0,
                                          this,
                                        ),
                                      ),
                                  },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
          v &&
            i(
              Hi,
              { ids: v, onClose: () => c(null), onDone: o },
              void 0,
              !1,
              void 0,
              this,
            ),
        ],
      },
      void 0,
      !0,
      void 0,
      this,
    )
  );
}
// a rule started from an order: the Rules page opens with its fabric and colour filled in
let ruleDraft = "";
function ep({ line: p, user: a, onClose: o }) {
  let [r, n] = Z(null),
    [v, c] = Z(null),
    d = u(),
    h = p.oid ? p.oid : "SO " + p.order,
    l = String(p.closedLots || "")
      .split(", ")
      .filter(Boolean),
    f =
      p.scope &&
      (l.length > 0 ||
        String(p.status || "").startsWith("Closed") ||
        String(p.stage || "").startsWith("Closed")),
    t = p.jobQty > 0 && p.kgu > 0 ? p.jobQty * p.kgu : 0,
    g = (b) =>
      c({
        x: {
          type: b,
          oid: p.oid || "",
          order: String(p.order || ""),
          cust: p.cust,
          brand: p.brand,
          fabric: p.fabric,
          colour: p.colour,
          uom: "KGS",
          origLot: l[0] || "",
        },
        hint: `Dyed already: ${p.jobQty ? `${P(p.jobQty, 2)} ${p.uom}` : "-"}${t ? ` (about ${R(t)} kg)` : ""}${l.length ? " - lot " + l.join(", ") : ""}. Enter the kg to dye again.`,
      }),
    m = async () => {
      let b = await L("/api/holds/release", { ids: [h] });
      if (b.ok) d(orderHoldMessage(b,"release"), "ok"), C(), o();
      else d(b.error, "err");
    };
  return i(
    wi,
    {
      title: p.cust,
      sub: `Order ${p.order}${p.oid ? " - ID " + p.oid : ""}`,
      onClose: o,
      footer: i(
        X,
        {
          children: [
            a.role === "planner" && p.fabric &&
              i("a", { class: "btn ghost", href: "#/rules", onClick: () => { ruleDraft = `fabric "${String(p.fabric).replace(/"/g, "")}" colour "${String(p.colour || "").replace(/"/g, "")}" `; }, children: "Create rule" }),
            a.role === "planner" &&
              f &&
              i(
                U,
                { icon: "repeat", onClick: () => g("INT"), children: "Re-dye" },
                void 0,
                !1,
                void 0,
                this,
              ),
            a.role === "planner" &&
              f &&
              i(
                U,
                {
                  icon: "repeat",
                  onClick: () => g("CUST"),
                  children: "Rejection",
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            a.role === "planner" &&
              (p.hold || p.status === "On hold") &&
              i(
                U,
                { kind: "primary", onClick: m, disabled:!!p.holdEligibility?.release, title:p.holdEligibility?.release, children: "Release" },
                void 0,
                !1,
                void 0,
                this,
              ),
            a.role === "planner" &&
              !p.hold && p.status !== "On hold" &&
              p.scope &&
              i(
                U,
                {
                  kind: "danger",
                  icon: "hold",
                  onClick: () => n([h]),
                  disabled:!!p.holdEligibility?.hold, title:p.holdEligibility?.hold,
                  children: "Hold",
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            a.role === "merch" &&
              p.status !== "On hold" &&
              p.scope &&
              i(
                U,
                {
                  kind: "danger",
                  icon: "hold",
                  onClick: () => n([h]),
                  children: "Ask to hold",
                },
                void 0,
                !1,
                void 0,
                this,
              ),
          ],
        },
        void 0,
        !0,
        void 0,
        this,
      ),
      children: [
        i(
          "div",
          {
            class: "col gap16",
            children: [
              i(
                "div",
                {
                  class: "row wrap",
                  children: [
                    i(M, { children: p.status }, void 0, !1, void 0, this),
                    i(Ti, { r: p.risk }, void 0, !1, void 0, this),
                    p.shade &&
                      i(ri, { name: p.shade }, void 0, !1, void 0, this),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                Li,
                {
                  rows: [
                    ["Fabric / article", p.fabric],
                    ["Colour", p.colour],
                    ["Actual dye colour", p.actualDyeColour],
                    ...(p.backer ? [
                      ["Backer", [p.backer.fabric,p.backer.colour,p.backer.gsm && p.backer.gsm+" GSM"].filter(Boolean).join(" · ")],
                      ["Backer status", [p.backer.status,p.backer.reason].filter(Boolean).join(" · ")],
                      ["Fresh Backer", p.backer.freshQty==null?"":P(p.backer.freshQty,4)+" "+p.backer.uom+" ("+P(p.backer.kg,1)+" kg)"],
                      ["Backer lots", p.backer.refs?.join(", ")],
                    ] : []),
                    ["Process", p.process],
                    ["Dyeing decision", p.dyeExclusion || p.processReview],
                    ["Material", p.stockStatus],
                    ["Brand", p.brand],
                    [
                      "Qty to dye",
                      p.pendQty
                        ? `${P(p.pendQty, 2)} ${p.uom} (${R(p.pendKg)} kg)`
                        : "",
                    ],
                    ["Kg from", p.kgSrc ? p.kgSrc + (p.product ? " - " + p.product : "") : ""],
                    ["Delivery date", I(p.del, "ddd dd-mmm-yy")],
                    ["Grouping", p.grp],
                    ["Fabric req. by", I(p.req, "ddd dd-mmm-yy")],
                    [
                      "Dye",
                      p.start
                        ? `${I(p.start, "ddd dd-mmm")}${p.end && p.end !== p.start ? " to " + I(p.end, "ddd dd-mmm") : ""}`
                        : "",
                    ],
                    ["Lot refs", p.ref],
                    ["Lots", p.nLots || ""],
                    ["Hold reason", p.holdWhy],
                  ["Prepared lot hold", p.heldPhysicalReason],
                    [
                      "Issued, not closed",
                      p.resQty ? `${P(p.resQty, 2)} ${p.uom}` : "",
                    ],
                    [
                      "Open jobcards",
                      p.openQty
                        ? `${P(p.openQty, 2)} ${p.uom}${p.jcCount ? " (" + p.jcCount + " jobcards)" : ""}`
                        : "",
                    ],
                    ["Job Card No.",p.jcNos||""],["Manual lot nos.", p.openLots],
                    ["ERP stage", p.stage],
                    ["ERP lot no.", p.lot],
                    ["Dyed lots (closed)", p.closedLots || ""],
                    [
                      "Jobcard qty (ERP)",
                      p.jobQty ? `${P(p.jobQty, 2)} ${p.uom}` : "",
                    ],
                    ["Dyeing schedule", p.ds],
                    ["Priority", p.pri || ""],
                    ["How clubbed", p.clubHow],
                    ["Merchandiser", p.merch],
                    ["Shade from", p.src],
                    ["ERP row", p.row],
                    ["Jobwork", p.jw ? "Party's fabric (jobwork list)" : ""],
                    [
                      "In a carried lot",
                      p.carryQty ? `${P(p.carryQty, 2)} ${p.uom}` : "",
                    ],
                  ],
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              p.scope &&
                i(
                  po,
                  {
                    x: p,
                    id: h,
                    canEdit: a.role === "planner" || a.role === "merch",
                    onSaved: o,
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        r &&
          i(
            Hi,
            {
              ids: r,
              onClose: () => n(null),
              onDone: o,
              request: a.role === "merch",
            },
            void 0,
            !1,
            void 0,
            this,
          ),
        v &&
          i(
            Sp,
            {
              x: v.x,
              hint: v.hint,
              lots: l,
              onClose: () => c(null),
              onSaved: () => {
                c(null), o();
              },
            },
            void 0,
            !1,
            void 0,
            this,
          ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function po({ x: p, id: a, canEdit: o, onSaved: r }) {
  let n = u(),
    v = !p.swatchSet && p.swatch && p.swatch.endsWith("?"),
    c = v ? p.swatch.replace(/^Last supply\s*/i, "").replace(/\s*\?$/, "") : "",
    d = p.swatchSet
      ? p.swatch.startsWith("Own") ? "OWN" : p.swatch.startsWith("Customer")
        ? "CUSTOMER"
        : "LAST"
      : "",
    [h, l] = Z(d),
    [f, t] = Z(
      p.swatchSet && d === "LAST"
        ? p.swatch.replace(/^Last supply\s*/i, "")
        : c,
    ),
    [g, m] = Z(!1),
    b = async (w, J) => {
      m(!0);
      let e = await L("/api/swatch", { key: a, type: w, lot: J });
      if ((m(!1), e.ok))
        n(
          w
            ? "Shade standard saved - plan refreshed"
            : "Shade standard removed",
          "ok",
        ),
          C(),
          r && r();
      else n(e.error, "err");
    };
  return i(
    "div",
    {
      class: "card pad",
      style: { background: "var(--surface-2)", boxShadow: "none" },
      children: [
        i(
          "div",
          {
            class: "row",
            children: [
              i(F, { n: "swatch", size: 18 }, void 0, !1, void 0, this),
              i(
                "b",
                { class: "grow", children: "Shade standard (swatch)" },
                void 0,
                !1,
                void 0,
                this,
              ),
              p.swatch
                ? i(Wi, { text: p.swatch }, void 0, !1, void 0, this)
                : i(
                    "span",
                    { class: "muted small", children: "not given" },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        v &&
          i(
            "div",
            {
              class: "small muted mt8",
              children: [
                "Suggested: the last supply of this customer, colour and fabric was lot ",
                c,
                ".",
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
        o &&
          i(
            "div",
            {
              class: "col gap8 mt12",
              children: [
                i(
                  pi,
                  {
                    value: h,
                    onChange: l,
                    options: [
                      ["", "Not given"],
                      ["CUSTOMER", "Customer swatch"],
                      ["OWN", "Own swatch"],
                      ["LAST", "Last supply"],
                    ],
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
                h === "LAST" &&
                  i(
                    "input",
                    {
                      class: "input",
                      placeholder: "Lot no. of the last supply",
                      value: f,
                      onInput: (w) => t(w.target.value),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                i(
                  "div",
                  {
                    class: "row wrap gap8",
                    children: [
                      v &&
                        i(
                          U,
                          {
                            size: "sm",
                            onClick: () => b("LAST", c),
                            disabled: g,
                            children: ["Use lot ", c],
                          },
                          void 0,
                          !0,
                          void 0,
                          this,
                        ),
                      i("div", { class: "grow" }, void 0, !1, void 0, this),
                      i(
                        U,
                        {
                          size: "sm",
                          kind: "primary",
                          disabled:
                            g ||
                            (h === "LAST" && !f.trim()) ||
                            (h === d &&
                              (h !== "LAST" ||
                                f ===
                                  p.swatch.replace(/^Last supply\s*/i, ""))),
                          onClick: () => b(h, h === "LAST" ? f.trim() : ""),
                          children: "Save",
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
                i(
                  "div",
                  {
                    class: "tiny muted",
                    children:
                      "Shown on the lab dip sheet, the dye-house card and the machine plan. Lines with a last-supply standard are dyed in their own lots.",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
var ao = ["W", "L", "M", "D", "B"];
function Sa(props) {
  return nathSession && props.user.role === "planner" && props.route.args[0] === "draft" ? i(DraftMachinePage,{}) : i(SavedMachinePage,props);
}
function OpeningWorkloadReview({data}) {
  const labels={WEIGHT_REVIEW:"Check the batch weight",NO_COMPATIBLE_MACHINE:"No compatible machine",
    OVER_CAPACITY:"Check machine capacity",BELOW_MINIMUM:"Below the minimum load",
    MACHINE_UNAVAILABLE:"Compatible machines unavailable",NO_FREE_SLOT:"Waiting for a free slot",NOT_COMPATIBLE:"Review batch requirements"};

  const expand=Ra().q.get("review")==="opening";
  const pending=data?.unscheduledOpening||[], held=(data?.heldOpening||[]).filter(x=>x.code==="PLANNER_HOLD"),
    excluded=[...(data?.processReviewOpening||[]),...(data?.heldOpening||[]).filter(x=>x.code!=="PLANNER_HOLD"),...(data?.excludedOpening||[])];
  if(!pending.length&&!excluded.length&&!held.length)return null;
  const allocationTable=items=>i("div",{class:"tablewrap",children:i("table",{class:"batch-review-table",children:[
    i("thead",{children:i("tr",{children:["Job Card","Order ID","Lot","Fabric","Colour","KG","Reason"].map(h=>i("th",{children:h},h))})}),
    i("tbody",{children:items.map((x,j)=>i("tr",{children:[(x.jobCards||[]).join(", "),x.orderId,x.lot,x.fabric,x.colour,x.kg,x.reason].map((v,k)=>i("td",{children:v},k))},j))})
  ]})});
  return i("section",{class:"card pad mb12 col gap8 noprint",children:[
    pending.length>0&&i("details",{open:expand||undefined,children:[i("summary",{children:`${pending.length} existing batches waiting for a suitable machine (${P(pending.reduce((n,x)=>n+x.kg,0))} KG)`}),i("p",{class:"small muted",children:"Check each lot against its machine limit. Reserve work already running."}),i("div",{class:"tablewrap",children:i("table",{class:"batch-review-table",children:[i("thead",{children:i("tr",{children:["Job Card","Order IDs","Lot","Fabric","Colour","KG","Why waiting"].map(h=>i("th",{children:h},h))})}),i("tbody",{children:pending.map((x,j)=>i("tr",{children:[(x.jobCards||[]).join(", "),(x.orderIds||[]).join(", "),x.lot,x.fabric,x.colour,x.kg,i("details",{children:[i("summary",{children:labels[x.code]||"Review machine fit"}),i("p",{children:x.reason}),x.alternative&&i("p",{children:[i("strong",{children:"Alternative: "}),x.alternative]}),x.machines?.length?i("table",{class:"t small",children:[i("thead",{children:i("tr",{children:["Machine","Holds (KG)","This lot","Why not"].map(h=>i("th",{children:h},h))})}),i("tbody",{children:x.machines.map(m=>i("tr",{children:[m.mc,m.max>m.cap?m.cap+" (most "+m.max+")":m.cap,m.load+"%",m.reason].map((v,k)=>i("td",{children:v},k))},m.mc))})]}):i("p",{children:x.evaluation||x.compatibleMachines?.join(", ")})]})].map((v,k)=>i("td",{children:v},k))},j))})]})}),i("a",{class:"btn outline",href:"#/settings",children:"Review machine settings"})]}),
    held.length>0&&i("details",{children:[i("summary",{children:`${held.length} prepared allocations on hold`}),i("p",{class:"small muted",children:"Physical lots remain intact. Release the held orders in Holds to return them to planning."}),allocationTable(held),i("a",{class:"btn outline",href:"#/holds",children:"Open Holds"})]}),
    excluded.length>0&&i("details",{children:[i("summary",{children:`${excluded.length} ERP allocations to check`}),i("p",{class:"small muted",children:"Check ERP quantities or record the approved bath in Settings."}),allocationTable(excluded)]})
  ]});
}
function PlannerMachineStatus({physical,capacity}) {
  if (!physical) return null;
  const readings=machineStatusMetrics(physical.counts,physical.machines.length);
  if(capacity) readings.push(["Free schedule slots",capacity.free]);
  return i("div",{class:"row wrap gap12 small noprint mb12","aria-label":"Live machine status",children:readings.map(([label,value])=>
    i("span",{children:[label," ",i("strong",{children:value})]},label))});
}
function useMachineActions(refresh) {
  const toast=u();
  return {request:L,refresh,notify:error=>{
    if(error) toast("Saved. "+error,"warn",9000);
    C();
  }};
}
function SavedMachinePage({ user: p, route: a }) {
  let o = Math.max(1, Math.trunc(Number(a.args[0])) || 1),
    { data: r, loading: n, error: v, reload: retry } = B("/api/plan/machine?day=" + o, [o]),
    [c, d] = Z(null),
    [h, l] = Z(!1);
  const actions=useMachineActions(retry);
  Fi(o + "|" + (r ? 1 : 0));
  if(n)return i(T,{});
  if(!r)return i("section",{class:"card bd machine-workspace col gap12",children:[i("h3",{children:"Unable to load machine plan"}),i("div",{class:"small muted",children:v||"Try again."}),i("div",{class:"row wrap gap8",children:[i(U,{kind:"outline",onClick:retry,children:"Retry"}),i("a",{class:"btn outline",href:"#/nath",children:"Planning Data"})]})]});
  if (r.noSavedPlan && r.hasPendency===false) return i("section",{class:"card bd col gap12",children:[i("h3",{children:"No machine plan yet"}),i(PlannerMachineStatus,{physical:r.physical}),i("a",{class:"btn primary",href:"#/nath",children:"Open Planning Data"})]}); if (r.noSavedPlan && nathSession && p.role === "planner") return i(DraftMachinePage,{});
  let f = r.day;
  const held=p.role==="planner" && i(HeldBatches,{plan:r,...actions});
  if (!f) return i("div",{class:"col gap12",children:[
    held,i(PartBoundary,{name:"Planning exceptions",children:i(Suspense,{fallback:null,children:i(MachineExceptions,{onResolved:retry})})}),i(OpeningWorkloadReview,{data:r}),i(PlannerMachineStatus,{physical:r.physical}),
    i(S,{icon:"grid",title:"No lots planned"})
  ]});
  let t = r.maxDay;
  const canIssueDay = !r.issued && f.date === r.issueDay && r.productionReady !== false;
  const action = r.productionAction;
  return i(
    "div",
    {
      class: "saved-machine-workspace",
      children: [
        r.productionReady===false&&action&&i("div",{class:"clean-alert noprint",role:"status",children:[
          i("span",{children:action.message}),
          i("a",{class:"btn outline small",href:action.kind==="opening"?"/imports/job-cards-opening":action.kind==="stock"?"/imports/greige-stock-u2":action.kind==="issue"?"#/issue":"#/nath",children:action.kind==="opening"?"Update Job Cards":action.kind==="stock"?"Update Stock":action.kind==="issue"?"Review Lots":"Planning Data"})
        ]}),
        i(PartBoundary,{name:"Planning exceptions",children:i(Suspense,{fallback:null,children:i(MachineExceptions,{onResolved:retry})})}),
        i(PlannerMachineStatus,{physical:r.physical,capacity:r.capacity}),
        i("div", {
          class: "printhead",
          children: i("div", {
            class: "jph",
            children: [
              i("img", { class: "jw", src: "/brand/jasmine-wordmark.png", alt: "Jasmine" }),
              i("div", {
                class: "grow",
                children: [
                  i("div", { class: "eyebrow", children: "Dyeing Planner \u00b7 Machine plan" }),
                  i("h2", { children: [I(f.date, "dddd dd-mmm-yyyy"), " (day ", f.day, ")"] }),
                ],
              }),
              i("img", { class: "jn", src: "/brand/nath-arts.png", alt: "Nath Arts" }),
            ],
          }),
        }),
        i("section",{class:"card machine-workspace machine-toolbar noprint mb12",children:[
          i("div",{class:"grow",children:[i("h2",{children:r.draftOnly?"Draft machine plan":"Saved machine plan"}),i("div",{class:"small muted",children:r.issued?"Issued — schedule locked":canIssueDay?"Next issue date — review before issue":"Planned schedule"})]}),
          i("div",{class:"machine-date-controls",children:[i(U,{kind:"outline",disabled:f.day<=1,onClick:()=>ci("/machine/"+(f.day-1)),children:"Previous"}),i("select",{class:"input","aria-label":"Saved machine plan date",value:String(f.day),onChange:e=>ci("/machine/"+e.target.value),children:Array.from({length:t},(_,j)=>i("option",{value:String(j+1),children:I(r.dates[j],"ddd dd-mmm-yyyy")},j))}),i(U,{kind:"outline",disabled:f.day>=t,onClick:()=>ci("/machine/"+(f.day+1)),children:"Next"})]})
        ]}),
        nathSession&&p.role==="planner"&&canIssueDay&&i("a",{class:"btn primary mb12",href:"#/issue",children:"Open Issue Plan"}),
        held,p.role==="planner"&&!r.issued&&!r.draftOnly&&i(ManualSlotEditor,{day:f.date,onSaved:retry}),
        i(
          "div",
          {
            class: "card pad mb12",
            children: [
              i(
                "div",
                {
                  class: "row wrap gap16",
                  children: [
                    i(
                      "div",
                      {
                        children: [
                          i(
                            "div",
                            { class: "small muted", children: "Lots" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              class: "bold",
                              style: { fontSize: "20px" },
                              children: [
                                f.lots,
                                " ",
                                i(
                                  "span",
                                  {
                                    class: "muted small",
                                    children: ["/ ", f.lotCap],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                          f.slots > f.lotCap &&
                            i(
                              "div",
                              {
                                class: "tiny muted",
                                children: [
                                  "lots/day limit - machines ",
                                  f.slots,
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      {
                        children: [
                          i(
                            "div",
                            { class: "small muted", children: "Kg" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              class: "bold",
                              style: { fontSize: "20px" },
                              children: [
                                R(f.kg),
                                " ",
                                i(
                                  "span",
                                  {
                                    class: "muted small",
                                    children: f.kgCap
                                      ? fi(f.kg / f.kgCap) + " of machine kg"
                                      : "",
                                  },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      {
                        children: [
                          i(
                            "div",
                            {
                              class: "small muted",
                              children: "Shade mix on general machines",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              class: "row wrap gap4 mt8",
                              children: f.mix.map((g, m) =>
                                i(
                                  "span",
                                  {
                                    class: `shade s${m + 1}`,
                                    title: [
                                      "White",
                                      "Light",
                                      "Medium",
                                      "Dark",
                                      "Black",
                                    ][m],
                                    children: [ao[m], " ", g],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                              ),
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    f.ded.length > 0 &&
                      i(
                        "div",
                        {
                          children: [
                            i(
                              "div",
                              {
                                class: "small muted",
                                children: "Dedicated machines",
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              "div",
                              {
                                class: "row wrap gap4 mt8",
                                children: f.ded.map((g) =>
                                  i(
                                    M,
                                    {
                                      kind: "info",
                                      children: [g.pool, ": ", g.lots],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                                ),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                    i("div", { class: "grow" }, void 0, !1, void 0, this),
                    i(
                      "div",
                      {
                        class: "row wrap noprint",
                        children: [
                          i(
                            U,
                            {
                              size: "sm",
                              kind: "ghost",
                              onClick: () => l(!h),
                              children: h ? "Full cards" : "Compact",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            U,
                            {
                              size: "sm",
                              icon: "print",
                              onClick: () => window.print(),
                              children: "Print",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          (p.role === "planner" || p.role === "director") &&
                            i(
                              x,
                              {
                                href: "/api/export/plan.xlsx",
                                children: "Excel (all days)",
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              !nathSession && canIssueDay &&
                p.role === "planner" &&
                i(
                  "div",
                  {
                    class: "mt12 noprint",
                    children: i(
                      V,
                      {
                        kind: "info",
                        children: [
                          "Next production issue - ",
                          i(
                            "a",
                            { href: "#/issue", children: "Issue plan" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          " sends all its lots to the greige store.",
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          sp,
          { md: f, physical: r.physical, compact: h, onOpen: (g) => d(g) },
          void 0,
          !1,
          void 0,
          this,
        ),
        c &&
          i(
            Bi,
            { lotRef: c, user: p, onClose: () => d(null),
              // Issued day: the physical lot is held or released here, once per lot, never under every card.
              physicalLot: p.role==="planner" && r.issued ? (()=>{const cell=f.rows?.flatMap(m=>m.cells||[]).find(x=>x.kind==="lot"&&x.ref===c);
                return cell?.canHold ? {cell,day:f.date,actions} : null;})() : null },
            void 0,
            !1,
            void 0,
            this,
          ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function sp({ md: p, physical, compact: a, onOpen: o, controls }) {
  const status = new Map(physical?.machines.map(machine=>[machine.name.trim().toUpperCase(),machine.state]));
  return i(
    "div",
    {
      class: "card machine-grid-card",
      children: i(
        "div",
        {
          class: "tablewrap machine-table-scroll",
          tabIndex: 0, "aria-label": "Saved machine schedule",
          style: { maxHeight: "none" },
          children: i(
            "table",
            {
              class: "mgrid responsive-machine-grid",
              children: [
                i(
                  "colgroup",
                  {
                    children: [
                      i("col", { class: "c-mc" }, void 0, !1, void 0, this),
                      Array.from({ length: p.maxB }).map(() =>
                        i("col", {}, void 0, !1, void 0, this),
                      ),
                      i("col", { class: "c-n" }, void 0, !1, void 0, this),
                      i("col", { class: "c-n" }, void 0, !1, void 0, this),
                      i("col", { class: "c-n" }, void 0, !1, void 0, this),
                      i("col", { class: "c-note" }, void 0, !1, void 0, this),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
                i(
                  "thead",
                  {
                    children: i(
                      "tr",
                      {
                        children: [
                          i(
                            "th",
                            { class: "mc", children: "M/C" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          Array.from({ length: p.maxB }).map((r, n) =>
                            i(
                              "th",
                              { children: ["Batch ", n + 1] },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                          ),
                          i(
                            "th",
                            { class: "n", children: "Lots" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "th",
                            { class: "n", children: "Kg" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "th",
                            { class: "n", children: "Load" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "th",
                            { children: "Note" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
                i(
                  "tbody",
                  {
                    children: p.rows.map((r) =>
                      i(
                        "tr",
                        {
                          class: r.down ? "down" : "",
                          children: [
                            i(
                              "td",
                              {
                                class: "mc machine-name",
                                children: [
                                  i(
                                    "div",
                                    { class: "mcname", children: r.mc },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                  i(
                                    "div",
                                    {
                                      class: "mccap",
                                      children: [P(r.cap), " kg"],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                                  physical && i("div",{class:"small muted noprint",title:"Current physical machine status",children:(status.get(r.mc.trim().toUpperCase())||"Unknown").replace("Unknown","Not recorded")}),
                                  r.ded &&
                                    i(
                                      "div",
                                      {
                                        class: "ded",
                                        children: [r.ded, " only"],
                                      },
                                      void 0,
                                      !0,
                                      void 0,
                                      this,
                                    ),
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                            r.cells.map((n,j) =>
                              i(
                                "td",
                                {
                                  "data-label": "Batch "+(j+1), class: n.kind==="none"?"machine-none":"machine-batch",
                                  children: [i(
                                    ro,
                                    {
                                      c: n,
                                      compact: a,
                                      onOpen: () => o && o(n.ref),
                                    },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ), n.transferMessage && i("div",{class:"small warn",children:
                                    "U-2 "+n.greigeAvailableKg+" KG · Short "+n.greigeShortageKg+" KG · U-3 "+n.u3AvailableKg+" KG · "+n.transferMessage}),
                                    n.kind==="lot" && controls?.(n)],
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            ),
                            i(
                              "td",
                              {
                                class: "num right machine-total", "data-label": "Lots",
                                style: { paddingTop: "10px" },
                                children: r.lots || "",
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              "td",
                              {
                                class: "num right machine-total", "data-label": "Total KG",
                                style: { paddingTop: "10px" },
                                children: r.kg ? R(r.kg) : "",
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              "td",
                              {
                                class: "num right machine-total", "data-label": "Load",
                                style: { paddingTop: "10px" },
                                children:
                                  r.util !== null && r.lots ? fi(r.util) : "",
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              "td",
                              {
                                class: r.note?"machine-total":"machine-none", "data-label":"Note",
                                style: { paddingTop: "10px" },
                                children:
                                  r.note &&
                                  i(
                                    M,
                                    {
                                      kind: r.down ? "crit" : "warn",
                                      children: r.note,
                                    },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                    ),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
        },
        void 0,
        !1,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
function ro({ c: p, compact: a, onOpen: o }) {
  if (p.kind === "lot") {
    let n = p.isBk
      ? p.ids
      : p.oids.length > 3 && a
        ? `${p.oids.slice(0, 3).join(", ")} +${p.oids.length - 3}`
        : p.oids.join(", ");
    return i(
      "div",
      {
        class: `lotcell s${p.seq}${p.opHold ? " op-held" : ""}`,
        style: a ? { minHeight: "56px" } : null,
        onClick: o,
        role: "button",
        tabIndex: 0,
        onKeyDown: (v) => v.key === "Enter" && o(),
        title: p.text,
        children: [
          p.lk &&
            i(
              "div",
              {
                class: "tagline",
                children:
                  p.lk === "carry"
                    ? "CARRIED"
                    : p.lk === "redye"
                      ? "RE-DYE"
                      : p.lk === "book"
                        ? "BOOKED"
                        : p.lk === "short" ? "METRES SHORT"
                        : p.lk === "combined" ? (p.tag === "MIXED BATH" ? "MIXED BATH" : ["VERIFIED CLUB","CLUBBED JOB CARDS"].includes(p.tag) ? "CLUBBED LOT" : "EXISTING LOT")
                        : p.lk === "jobwork" ? "JOBWORK" : (p.tag || ""),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
          p.rules && p.rules.length > 0 &&
            i("div", { class: "tagline rule-tag", title: "Rules: " + p.ruleTxt, children: "RULE " + p.rules.join(", ") }),
          p.opHold && i("div", { class: "tagline held-tag", title: "Held: existing Job Card reconciliation - not issuable until resolved", children: "HELD" }),
          (p.prePlan || (!p.lk && p.tag?.startsWith("PRE-PLAN"))) &&
            i(
              "div",
              { class: "tagline", children: p.prePlan || "Fixed Plan" },
              void 0,
              !1,
              void 0,
              this,
            ),
          i(
            "div",
            {
              class: "l1",
              children: [
                i(
                  "span",
                  { class: "ellipsis", children: p.colour },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
                i(
                  "span",
                  { class: "kg", children: [R(p.kg), " kg"] },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
          i(
            "div",
            { class: "ellipsis", children: p.cust },
            void 0,
            !1,
            void 0,
            this,
          ),
          !a &&
            i(
              "div",
              { class: "ids", children: ["ID ", n] },
              void 0,
              !0,
              void 0,
              this,
            ),
          !a &&
            i(
              "div",
              {
                class: "ellipsis",
                style: { opacity: 0.85 },
                children: p.fabric,
              },
              void 0,
              !1,
              void 0,
              this,
            ),
          !a && p.util!=null && i("div",{class:"lotno ellipsis",title:p.materialInfo,children:[
            Math.round(p.util*100)+"% load",p.material&&" · "+({"jobwork-review":"Check receipt",jobwork:"Party stock",made:"Prepared",ok:"U-2 available",none:"Check U-2",short:"U-2 short"}[p.material]||p.material),
            p.execution && " · "+[p.execution.startMinute,p.execution.endMinute].map(m=>String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0")).join("–")]}),
          !a && p.small && p.lowReason && i("div",{class:"lotno ellipsis",title:p.lowReason,style:{fontWeight:700},children:"⚠ Small lot: "+p.lowReason}),
          p.requiredBy && i("div",{class:"lotno ellipsis",title:p.delay,children:["Required by ",I(p.requiredBy,"dd-mmm"),p.delay&&" · Late"]}),
          !a && p.jobCards?.length>0 && i("div",{class:"lotno ellipsis",title:p.jobCards.join(", "),children:"JC "+p.jobCards.join(", ")}),
          !a &&
            p.openLots &&
            i(
              "div",
              { class: "lotno ellipsis", children: ["LOT ", p.openLots] },
              void 0,
              !0,
              void 0,
              this,
            ),
          !a &&
            p.swatch &&
            i(
              "div",
              { class: "sw ellipsis", children: ["STD ", p.swatch] },
              void 0,
              !0,
              void 0,
              this,
            ),
          i(
            "div",
            {
              class: "flags",
              children: [
                p.small &&
                  i(
                    "span",
                    {
                      class: "flag",
                      title: p.lowReason ? "Below the minimum load: " + p.lowReason : "Lot below the minimum machine load",
                      children: "SMALL",
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                p.labdip === "NEEDED" &&
                  i(
                    "span",
                    { class: "flag", title: "Lab dip needed", children: "LD" },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
        ],
      },
      void 0,
      !0,
      void 0,
      this,
    );
  }
  let r =
    { down: "downcell", free: "freecell", reserved: "rescell" }[p.kind] ||
    "nocell";
  return i(
    "div",
    { class: r, style: a ? { minHeight: "56px" } : null, children: p.text },
    void 0,
    !1,
    void 0,
    this,
  );
}
function MatchedLot({hit,scope,user,refresh}) {
  const notify=u(), day=hit.day;
  const read=B(scope==="closing"?"/api/issued/"+day:"/api/stages?day="+day,[day]);
  if (!read.data) return i(T,{read});
  const lot=read.data.lots.find(x=>x.ref.toUpperCase()===hit.ref.toUpperCase());
  if (!lot) return i("p",{children:"The issued lot changed. Refresh this search."});
  const saved=async()=>{await read.reload();refresh();};
  const canEdit=user.role==="planner";
  if (scope==="closing") return i(ClosingBatch,{lot,day,canEdit:canEdit||user.role==="dyehouse",canHold:read.data.canHold,
    reasons:read.data.reasons,refresh:saved,machines:read.data.machineNames||[],request:L,notify,formatDate:d=>I(d,"iso"),today:I(ii(),"iso")});
  if (scope==="lab") return i(bo,{l:lot,day,canEdit:(canEdit||user.role==="lab")&&lot.labdip==="NEEDED"&&!lot.lotMakingLocked,canExempt:user.role==="lab"&&!lot.lotMakingLocked,onSaved:saved});
  return i(co,{l:lot,day,canEdit:(canEdit||user.role==="greige")&&!lot.lotMakingLocked,onSaved:saved,overdue:false});
}
function sa(p, a, o) {
  if (a && p.some((c) => c.day === a)) return a;
  const current=p.filter(d=>!d.history);
  if (current.length) p=current;
  let r = ii(),
    n = p.find((c) => c.day >= r && o(c) > 0);
  if (n) return n.day;
  return (p.find((c) => c.day >= r) || p[p.length - 1] || {}).day || 0;
}
function xa({ days: p, day: a, base: o, sub: r }) {
  Fi(a);
  if (p.length>12) return i("label",{class:"row mb12",children:["Issued date",i("select",{class:"input",value:a,
    onChange:e=>ci(o+e.target.value),children:p.slice().reverse().map(x=>i("option",{value:x.day,
    children:I(x.day,"ddd dd-mmm-yyyy")+" · "+(x.history?"Excel history":r(x))},x.day))})]});
  return (
    i(
      "div",
      {
        class: "chips daychips mb12",
        children: p.map((n) =>
          i(
            "button",
            {
              type: "button",
              class: `chip ${n.day === a ? "on" : ""}`,
              onClick: () => ci(o + n.day),
              children: [
                i(
                  "b",
                  { children: I(n.day, "ddd d mmm") },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
                i(
                  "span",
                  { class: "d", children: r(n) },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
        ),
      },
      void 0,
      !1,
      void 0,
      this,
    )
  );
}
function oo({ lots: p, mc: a, setMc: o, doneOf: r }) {
  let n = [...new Set(p.map((v) => v.mc))];
  if (n.length < 2) return null;
  return i(
    "div",
    {
      class: "chips mb12 lot-making-machine-filter",
      children: ["ALL", ...n].map((v) =>
        i(
          "button",
          {
            type: "button",
            class: `chip ${a === v ? "on" : ""}`,
            onClick: () => o(v),
            children: [
              v === "ALL" ? "All machines" : v,
              v !== "ALL" &&
                i(
                  "span",
                  {
                    class: "d",
                    children: [
                      p.filter((c) => c.mc === v && r(c)).length,
                      "/",
                      p.filter((c) => c.mc === v).length,
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
var Va = (p) =>
  p
    ? i(
        M,
        {
          kind: p === "OK" ? "good" : p === "PART" ? "warn" : "crit",
          title: "From the greige stock report",
          children:
            p === "OK"
              ? "In stock"
              : p === "PART"
                ? "Part in stock"
                : "Not in stock",
        },
        void 0,
        !1,
        void 0,
        this,
      )
    : null;
function Da({ user: p, route: a }) {
  let o = ["make", "short", "stock"].includes(a.args[0]) ? a.args[0] : "make";
  s(()=>{if(o==="stock")navigateHost("/tools/fabric-mapping?scope=plan");},[o]);
  return i(
    "div",
    {
      children: [
        i(
          "div",
          {
            class: "toolbar",
            children: i(
              pi,
              {
                value: o,
                onChange: (r) => r === "stock" ? navigateHost("/tools/fabric-mapping?scope=plan") : ci("/greige/" + r),
                options: [
                  ["make", "Lot making"],
                  ["short", "Greige shortage"],
                  ["stock", "Match fabric names"],
                ],
              },
              void 0,
              !1,
              void 0,
              this,
            ),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        o === "make" &&
          i(
            no,
            { user: p, want: Number(a.args[1]) || 0, focus:a.q?.get("q")||"" },
            void 0,
            !1,
            void 0,
            this,
          ),
        o === "short" && i(lo, { user: p }, void 0, !1, void 0, this),
        o === "stock" && i("a",{href:"/tools/fabric-mapping?scope=plan",children:"Open Fabric Name Mapping"}),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function no({ user: p, want: a, focus="" }) {
  let { data: o, error: readError, reload: readAgain } = B("/api/stages");
  if (!o) return i(T, { read: { error: readError, reload: readAgain } }, void 0, !1, void 0, this);
  let r = [...o.days].sort((c, d) => c.day - d.day);
  if (!r.length)
    return i(
      S,
      {
        icon: "roll",
        title: "Nothing issued yet",
        children: ["Issue a verified plan to start lot making.", p.role === "planner" ? i("div", {class:"mt8", children:i(U,{kind:"primary",onClick:()=>ci("/issue"),children:"Open Issue Plan"})}) : null],
      },
      void 0,
      !1,
      void 0,
      this,
    );
  let n = (c) => c.counts.lots - c.counts.made - c.counts.short,
    v = sa(r, a, n);
  return i(
    X,
    {
      children: [
        i(
          xa,
          {
            days: r,
            day: v,
            base: "/greige/make/",
            sub: (c) =>
              c.counts.short
                ? `${c.counts.made} made · ${c.counts.short} short`
                : n(c) === 0 ? "All made" : `${c.counts.made}/${c.counts.lots} made`,
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        v ? i(vo, { day: v, user: p, focus }, v+":"+focus, !1, void 0, this) : null,
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function vo({ day: p, user: a, focus="" }) {
  let { data: o, reload: r, error: readError } = B("/api/stages?day=" + p, [p]),
    [filter, v] = Z(focus?"all":""),
    [c, d] = Z("ALL"),
    [h, l] = Z(focus),
    [f, t] = Z(!1),
    g = a.role === "planner" || a.role === "greige";
  if (!o) return i(T, { read: { error: readError, reload: r } }, void 0, !1, void 0, this);
  const n=filter || (h.trim() || o.history?"all":"todo");
  let { lots: m, counts: b } = o,
    w = m.filter((y) => !y.greige && !y.history),
    e = h.trim().toUpperCase(),
    k = e ? [] : m.filter(
      (y) =>
        (c === "ALL" || y.mc === c) &&
        (n === "all" ||
          (n === "todo" && !y.history && !y.greige) ||
          (n === "made" && y.greige === "MADE") ||
          (n === "short" && y.greige === "SHORT")),
    ),
    J = ii() > o.greigeBy && k.some(lot=>!lot.history&&!lot.greige && !lot.closing?.status),
    $ = new Map();
  for (let y of w) {
    let A = $.get(y.fabric) || {
      fabric: y.fabric,
      kg: 0,
      lots: 0,
      stock: new Set(),
    };
    if (((A.kg += y.greigeKg ?? y.kg), A.lots++, y.stock)) A.stock.add(y.stock);
    $.set(y.fabric, A);
  }
  let z = [...$.values()].sort((y, A) => A.kg - y.kg);
  return i(
    "div",
    {
      children: [
        g&&i(DepartmentFileBack,{kind:"lotmaking",day:p,reload:r}),
        readError && i(StaleRead, { message: readError, retry: r }),
        i(
          "div",
          {
            class: "card pad mb12",
            children: [
              i(
                "div",
                {
                  class: "row wrap gap16 stack-phone",
                  children: [
                    i(
                      "div",
                      {
                        class: "grow",
                        children: [
                          i(
                            "div",
                            {
                              class: "small muted",
                              children: "Dyeing date",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "h2",
                            {
                              class: "daytitle",
                              style: { fontSize: "22px" },
                              children: I(p, "dddd dd-mmm-yyyy"),
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              class: "row wrap gap12 mt8 small",
                              children: [
                                i(
                                  "span",
                                  {
                                    children: [
                                      "Make by ",
                                      i(
                                        "b",
                                        {
                                          children: I(o.greigeBy, "ddd dd-mmm"),
                                        },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "span",
                                  {
                                    children: [
                                      i(
                                        "b",
                                        { children: b.made },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      "/",
                                      b.lots,
                                      " lots made",
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                                b.short > 0 &&
                                  i(
                                    "span",
                                    {
                                      class: "badge crit",
                                      children: [b.short, " greige short"],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                                w.length > 0 &&
                                  i(
                                    "span",
                                    {
                                      children: [
                                        i(
                                          "b",
                                          { children: w.length },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        " to make (",
                                        R(
                                          w.reduce(
                                            (y, A) => y + (A.greigeKg ?? A.kg),
                                            0,
                                          ),
                                        ),
                                        " kg greige)",
                                      ],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                                J &&
                                  i(
                                    "span",
                                    { class: "badge crit", children: "Overdue" },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              class: "mt8",
                              style: { maxWidth: "460px" },
                              children: i(
                                ki,
                                {
                                  v: b.lots ? (b.made + b.short) / b.lots : 0,
                                  kind:
                                    w.length === 0 ? "good" : J ? "crit" : "",
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      {
                        class: "col",
                        style: { alignItems: "flex-end" },
                        children: [
                          i(
                            x,
                            {
                              href: `/api/export/day/${p}/lotmaking.xlsx`,
                              kind: "primary",
                              children: "Lot making sheet",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          z.length > 0 &&
                            i(
                              U,
                              {
                                size: "sm",
                                kind: "ghost",
                                icon: "roll",
                                onClick: () => t(!f),
                                children: [
                                  f ? "Hide" : "Greige to pull",
                                  " (",
                                  z.length,
                                  " fabrics)",
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              f &&
                i(
                  "div",
                  {
                    class: "tablewrap mt12",
                    children: i(
                      "table",
                      {
                        class: "t",
                        children: [
                          i(
                            "thead",
                            {
                              children: i(
                                "tr",
                                {
                                  children: [
                                    i(
                                      "th",
                                      { children: "Fabric / quality" },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    i(
                                      "th",
                                      { class: "n", children: "Lots" },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    i(
                                      "th",
                                      { class: "n", children: "Kg to make" },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    i(
                                      "th",
                                      { children: "Stock report" },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "tbody",
                            {
                              children: z.map((y) =>
                                i(
                                  "tr",
                                  {
                                    children: [
                                      i(
                                        "td",
                                        { children: y.fabric },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "td",
                                        { class: "n", children: y.lots },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "td",
                                        { class: "n", children: R(y.kg) },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "td",
                                        {
                                          children: y.stock.size
                                            ? [...y.stock].map((A) => Va(A))
                                            : i(
                                                "span",
                                                {
                                                  class: "muted small",
                                                  children: "not in report",
                                                },
                                                void 0,
                                                !1,
                                                void 0,
                                                this,
                                              ),
                                        },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                              ),
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),

            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "toolbar lot-making-toolbar",
            children: [
              i(
                pi,
                {
                  value: n,
                  onChange: v,
                  options: [
                    ["todo", `Pending (${w.length})`],
                    ["made", `Made (${b.made})`],
                    ["short", `Greige short (${b.short})`],
                    ["all", `All (${b.lots})`],
                  ],
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "input",
                {
                  class: "input lot-making-search",
                  placeholder: "Find lot / ID / fabric / colour",
                  value: h,
                  onInput: (y) => l(y.target.value),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          oo,
          { lots: m, mc: c, setMc: d, doneOf: (y) => y.greige === "MADE" },
          void 0,
          !1,
          void 0,
          this,
        ),
        e && i(ProductionResults,{scope:"greige",query:h,status:n,mc:c,renderLot:(hit,refresh)=>i(MatchedLot,{hit,scope:"greige",user:a,refresh})}),
        !e && k.length === 0 &&
          i(
            S,
            {
              title:
                "No matching lots",
            },
            void 0,
            !1,
            void 0,
            this,
          ),
        i(
          "div",
          {
            class: "lots-grid lot-making-grid",
            children: k.map((y) =>
              i(
                co,
                { l: y, day: p, canEdit: g&&!y.lotMakingLocked, onSaved: r, overdue:!y.history&&J&&!y.closing?.status },
                y.ref,
                !1,
                void 0,
                this,
              ),
            ),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function co({l,day,canEdit,onSaved,overdue}) {
  const confirm=vi(), notify=u();
  return i(LotMakingCard,{lot:l,day,canEdit,overdue,confirm,notify,save:L,formatKg:R,formatAudit:hi,stockBadge:Va(l.stock),
    onSaved:async result=>{
      const fresh=await onSaved();
      if(result?.replanned)C();
      return fresh;
    }});
}
function $p({ rep: p, user: a, compact: o }) {
  if (!p)
    return i(
      V,
      {
        kind: "warn",
        children: [
          "No greige stock report imported yet - lots are not checked against the stock (the greige store checks them at lot making).",
          " ",
          (a.role === "planner" || a.role === "greige") &&
            i(
              "a",
              { href: "#/nath", children: "Import / verify stock reports" },
              void 0,
              !1,
              void 0,
              this,
            ),
        ],
      },
      void 0,
      !0,
      void 0,
      this,
    );
  let r = !nathSession && Math.floor(p.imported_at) < ii();
  return i(
    "div",
    {
      class: `notice ${!p.ok ? "crit" : r ? "warn" : "info"}`,
      children: [
        i(F, { n: !p.ok || r ? "alert" : "info" }, void 0, !1, void 0, this),
        i(
          "div",
          {
            class: "grow",
            children: [
              "Stock report ",
              i("b", { children: p.name }, void 0, !1, void 0, this),
              " - imported ",
              hi(p.imported_at),
              p.by ? " by " + p.by : "",
              p.ok ? ` - ${P(p.items)} items, ${R(p.totalKg)} kg` : "",
              ".",
              !o &&
                p.stamp &&
                i(
                  "span",
                  { class: "muted", children: [" ", p.stamp] },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
              !p.ok &&
                i("div", { children: p.error }, void 0, !1, void 0, this),
              p.ok &&
                r &&
                i(
                  "div",
                  {
                    children:
                      "Not today's report - import the latest one so the stock flags are right.",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function lo({ user: p }) {
  let { data: a, error: requestError, reload: retry } = B("/api/greige"),
    [o, r] = Z("");
  if (!a) return requestError ? i(PlanRequestError,{message:requestError,retry}) : i(T, {});
  let n = a.report?.ok ? a.byFabric.filter((d) => d.stock !== null && d.short > 0) : [],
    v = a.report?.ok ? (a.byOrder || []).filter((d) => d.status!=="UNMATCHED" && (!o || d.fabric === o)) : [],
    c = ii();
  return i(
    "div",
    {
      class: "col gap16",
      children: [
        i("section",{class:"clean-status col gap8",children:[
          (a.stockSynced===false||!a.report?.ok)&&i("div",{class:"clean-alert",role:"status",children:[i(F,{n:"alert"}),i("div",{class:"grow",children:[i("strong",{children:"Stock needs updating"}),i("div",{class:"small",children:a.report?.ok?"Saved shortage preview. Re-plan with current stock before arranging production.":"Verify current stock before calculating shortages."})]}),i("a",{class:"btn outline small",href:"#/nath",children:"Review planning data"})]}),
          a.report?.ok&&a.unmatched?.length>0&&i("div",{class:"clean-review-actions",children:[i("div",{class:"grow",children:[i("strong",{children:a.unmatched.length+" fabrics need matching"}),i("div",{class:"small muted",children:"Unmatched names are excluded from quantity shortages."})]}),i("a",{class:"btn outline small",href:"/tools/fabric-mapping?scope=plan",children:"Match fabrics"})]}),
          i(StockReportDetails,{report:a.report})
        ]}),
        i(
          "div",
          {
            class: "card",
            children: [
              i(
                "div",
                {
                  class: "hd",
                  children: [
                    i(
                      "div",
                      {
                        class: "grow",
                        children: [
                          i(
                            "h3",
                            { children: "Greige short - fabric-wise" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              class: "small muted",
                              children: [
                                a.horizon ? "Through " + I(a.horizon,"dd-mmm-yyyy") + " and outstanding issued work." : "Outstanding greige requirements.",
                                a.report?.report_date && " Stock as of " + a.report.report_date + ".",
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      x,
                      {
                        href: "/api/export/greige-short.xlsx",
                        children: "Excel",
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "bd",
                  children: [
                    i(
                      j,
                      {
                        max: !1,
                        rows: n,
                        keyOf: (d) => d.key,
                        onRow: (d) => r(o === d.fabric ? "" : d.fabric),
                        empty: i(
                          "div",
                          {
                            class: "muted small",
                            style: { padding: "12px 0" },
                            children: a.report?.ok
                              ? "No matched fabric shortage in the planning horizon. Review unmatched names separately."
                              : "Verify stock before calculating shortages.",
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                        cols: [
                          {
                            h: "Fabric / quality",
                            cls: "wrap",
                            r: (d) =>
                              i(
                                "b",
                                { children: d.fabric },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                          },
                          { h: "Stock kg", n: !0, r: (d) => R(d.stock) },
                          { h: "Stock by unit", r: (d) => (d.sourceBalances||[]).map(x=>x.unit+" "+R(x.kg)+" KG").join(" · ")||"—" },
                          { h: "Needed kg", n: !0, r: (d) => R(d.need) },
                          {
                            h: "Short kg",
                            n: !0,
                            r: (d) =>
                              i(
                                "b",
                                {
                                  style: { color: "var(--crit-text)" },
                                  children: d.stock === null ? "Not matched" : R(d.short),
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                          },
                          {
                            h: "U-3 available KG",
                            r: d=>d.transferMessage ? d.u3AvailableKg+" · "+d.transferMessage : "—",
                          },
                          {
                            h: "Lots short",
                            n: !0,
                            r: (d) => `${d.shortLots} of ${d.lots}`,
                          },
                          {
                            h: "First short lot",
                            r: (d) =>
                              i(
                                "span",
                                {
                                  class: "nowrap",
                                  children: I(d.firstShort, "ddd dd-mmm"),
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                          },
                          {
                            h: "Greige needed by",
                            r: (d) =>
                              d.neededBy
                                ? i(
                                    "span",
                                    {
                                      class: `nowrap ${d.neededBy <= c ? "badge crit" : ""}`,
                                      children: I(d.neededBy, "ddd dd-mmm"),
                                    },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  )
                                : "",
                          },
                        ],
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    n.length > 0 &&
                      i(
                        "div",
                        {
                          class: "small muted mt8",
                          children: "Tap a fabric to see its Order IDs below.",
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "card",
            children: [
              i(
                "div",
                {
                  class: "hd",
                  children: [
                    i(
                      "h3",
                      {
                        class: "grow",
                        children: "Greige short - Order ID-wise",
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    o &&
                      i(
                        "span",
                        {
                          class: "chip on",
                          onClick: () => r(""),
                          style: { cursor: "pointer" },
                          children: [
                            o,
                            i(
                              F,
                              { n: "x", size: 14 },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                    i(
                      "span",
                      {
                        class: "small muted",
                        children: [v.length, " order lines"],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "bd",
                  children: i(
                    j,
                    {
                      rows: v,
                      keyOf: (d) => d.oid,
                      empty: i(
                        "div",
                        {
                          class: "muted small",
                          style: { padding: "12px 0" },
                          children: a.report?.ok ? "No matched order-line shortage." : "Verify stock before calculating shortages.",
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      cols: [
                        {
                          h: "Order ID",
                          r: (d) =>
                            i(
                              "span",
                              { class: "num bold", children: d.oid && i("a",{href:"/orders/detail/"+encodeURIComponent(d.oid),class:"linkbtn",children:d.oid}) },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                        },
                        {
                          h: "Customer",
                          cls: "wrap",
                          r: (d) =>
                            i(
                              X,
                              {
                                children: [
                                  d.cust,
                                  i(
                                    "div",
                                    {
                                      class: "small muted",
                                      children: ["Order ", d.order],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                        },
                        {
                          h: "Fabric / colour",
                          cls: "wrap",
                          r: (d) =>
                            i(
                              X,
                              {
                                children: [
                                  d.fabric,
                                  i(
                                    "div",
                                    {
                                      class: "small muted",
                                      children: d.colour,
                                    },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                        },
                        { h: "Short KG", n: !0, r: (d) => R(d.kg) },
                        {
                          h: "Lots",
                          cls: "ids",
                          r: (d) =>
                            i(
                              "span",
                              {
                                title: d.refs.join(", "),
                                children: [
                                  d.lots,
                                  " - ",
                                  d.refs.slice(0, 3).join(", "),
                                  d.refs.length > 3 ? " ..." : "",
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                        },
                        {
                          h: "First dyeing",
                          r: (d) =>
                            i(
                              "span",
                              {
                                class: "nowrap",
                                children: I(d.day, "ddd dd-mmm"),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                        },
                        {
                          h: "Greige by",
                          r: (d) =>
                            i(
                              "span",
                              {
                                class: `nowrap ${d.neededBy && d.neededBy <= c ? "badge crit" : ""}`,
                                children: I(d.neededBy, "ddd dd-mmm"),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                        },
                        {
                          h: "Stock",
                          r: (d) =>
                            i(
                              "span",
                              {
                                class: "row gap4",
                                children: [
                                  d.status === "PART"
                                    ? i(
                                        M,
                                        { kind: "warn", children: "Part" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      )
                                    : i(
                                        M,
                                        { kind: "crit", children: d.status === "UNMATCHED" ? "Not matched" : "Short" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                  d.issued &&
                                    i(
                                      M,
                                      { kind: "info", children: "Issued" },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                        },
                      ],
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "card",
            children: [
              i(
                "div",
                {
                  class: "hd",
                  children: [
                    i(
                      "div",
                      {
                        class: "grow",
                        children: [
                          i(
                            "h3",
                            { children: "On hold - greige not ready" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              class: "small muted",
                              children:
                                "Manual holds stay in place until released in Holds.",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      "span",
                      {
                        class: "small muted",
                        children: [a.held.length, " order lines"],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "bd",
                  children: i(
                    j,
                    {
                      max: !1,
                      rows: a.held,
                      keyOf: (d) => d.oid,
                      empty: i(
                        "div",
                        {
                          class: "muted small",
                          style: { padding: "12px 0" },
                          children: "No order line on hold for greige.",
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      cols: [
                        {
                          h: "Order ID",
                          r: (d) =>
                            i(
                              "span",
                              { class: "num bold", children: d.oid && i("a",{href:"/orders/detail/"+encodeURIComponent(d.oid),class:"linkbtn",children:d.oid}) },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                        },
                        { h: "Customer", cls: "wrap", r: (d) => d.cust },
                        {
                          h: "Order",
                          r: (d) =>
                            i(
                              "span",
                              { class: "num", children: d.order },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                        },
                        { h: "Fabric", cls: "wrap", r: (d) => d.fabric },
                        { h: "Colour", r: (d) => d.colour },
                        { h: "Kg", n: !0, r: (d) => R(d.kg) },
                        {
                          h: "Req. by",
                          r: (d) =>
                            i(
                              "span",
                              { class: "nowrap", children: I(d.req, "dd-mmm") },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                        },
                        {
                          h: "Since",
                          r: (d) =>
                            i(
                              "span",
                              {
                                class: "nowrap",
                                children: I(d.since, "dd-mmm"),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                        },
                        {
                          h: "Reason",
                          cls: "wrap",
                          r: (d) =>
                            i(
                              "span",
                              { class: "small", children: d.why },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                        },
                        {
                          h: "In report",
                          r: (d) =>
                            d.inReport
                              ? i(
                                  M,
                                  { kind: "info", children: "Yes" },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                )
                              : i(
                                  "span",
                                  { class: "muted small", children: "no" },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                        },
                      ],
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function ho({ user: p }) {
  let a = u(),
    { data: o, reload: r, error: readError } = B("/api/greige"),
    [n, v] = Z(""),
    [c, d] = Z({}),
    [h, l] = Z("");
  if ((s(() => d({}), [o]), !o)) return i(T, { read: { error: readError, reload: r } }, void 0, !1, void 0, this);
  let f = p.role === "planner" || p.role === "greige",
    t = async (e) => {
      for (let k of e) {
        v("Reading " + k.name + "...");
        let $ = await zi("/api/import", k);
        if ($.ok && $.kind === "G")
          a(
            `Stock report ${$.name}${$.sheet ? ` (sheet ${$.sheet})` : ""}: ${P($.items)} items, ${R($.totalKg)} kg${$.erpNames ? `, ${P($.erpNames)} with ERP name` : ""}${$.released ? ` - ${$.released} order line(s) on hold released` : ""}`,
            "ok",
            8000,
          );
        else if ($.ok)
          a(`${$.label}: ${$.name} imported (not a stock report).`, "", 8000);
        else a($.error, "err", 1e4);
      }
      v(""), C(), r();
    },
    g = o.stockChoices || [...new Set(o.stockNames.flatMap((e) => e.names))].sort(),
    m = async (e) => {
      v("Saving...");
      let k = await L("/api/greige/map", { rows: e });
      if ((v(""), k.ok))
        a(
          `Names saved${k.released ? ` - ${k.released} order line(s) on hold released` : ""}.${k.replanError ? " Re-plan required: " + k.replanError : ""}`,
          "ok",
        );
      else a(k.error, "err");
      C(), r();
    },
    b = h.trim().toUpperCase(),
    w = o.stockNames
      .filter((e) => !b || e.names.join(" ").toUpperCase().includes(b))
      .sort((e, k) => k.kg - e.kg),
    J = o.heads || {};
  return i(
    "div",
    {
      class: "col gap16",
      children: [
        i("div",{class:"row wrap gap8",children:[i("a",{class:"btn outline",href:"/stock/greige",target:"_top",children:"Open Greige Stock"}),i("a",{class:"btn ghost",href:"/tools/fabric-mapping",target:"_top",children:"NathColor Fabric Mapping"}),p.role==="planner"&&i("a",{class:"btn ghost",href:"#/nath",children:"Planning Data"})]}),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function ja({ user: p, route: a }) {
  let { data: o, error: readError, reload: readAgain } = B("/api/stages");
  if (!o) return i(T, { read: { error: readError, reload: readAgain } }, void 0, !1, void 0, this);
  let r = [...o.days]
    .filter((c) => c.counts.lab > 0 || c.history)
    .sort((c, d) => c.day - d.day);
  if (!r.length)
    return i(
      S,
      {
        icon: "flask",
        title: "No lab dips to do",
        children: o.days.length ? "No lab dips required for the issued days." : ["Lab dips appear after a production plan is issued.", p.role === "planner" ? i("div", {class:"mt8",children:i(U,{kind:"primary",onClick:()=>ci("/issue"),children:"Open Issue Plan"})}) : null],
      },
      void 0,
      !1,
      void 0,
      this,
    );
  let n = (c) => c.counts.lab - c.counts.labOk - c.counts.labNot,
    v = sa(r, Number(a.args[0]) || 0, n);
  return i(
    X,
    {
      children: [
        i(
          xa,
          {
            days: r,
            day: v,
            base: "/labdip/",
            sub: (c) =>
              n(c) === 0
                ? `${c.counts.labOk}/${c.counts.lab} OK`
                : `${c.counts.lab - n(c)}/${c.counts.lab} done`,
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        v ? i(go, { day: v, user: p, focus:a.q?.get("q")||"" }, v+":"+(a.q?.get("q")||""), !1, void 0, this) : null,
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function go({ day: p, user: a, focus="" }) {
  let { data: o, reload: r, error: readError } = B("/api/stages?day=" + p, [p]),
    [filter, v] = Z(focus?"all":""),
    [c, d] = Z(focus),
    h = a.role === "planner" || a.role === "lab";
  if (!o) return i(T, { read: { error: readError, reload: r } }, void 0, !1, void 0, this);
  const n=filter || (c.trim() || o.history?"all":"todo");
  let l = o.lots.filter((J) => J.labdip === "NEEDED" || J.lab === "EXEMPT"),
    f = l.filter((J) => !J.history && !J.lab),
    t = l.filter((J) => J.lab === "OK").length,
    g = l.filter((J) => J.lab === "NOTOK").length,
    m = ii() > o.labBy && f.length > 0,
    b = c.trim().toUpperCase(),
    w = b ? [] : l.filter(
      (J) =>
        (n === "all" ||
          (n === "todo" && !J.history && !J.lab) ||
          (n === "ok" && J.lab === "OK") ||
          (n === "not" && J.lab === "NOTOK")),
    );
  return i(
    "div",
    {
      children: [
        h&&i(DepartmentFileBack,{kind:"labdip",day:p,reload:r}),
        i(
          "div",
          {
            class: "card pad mb12",
            children: [
              i(
                "div",
                {
                  class: "row wrap gap16 stack-phone",
                  children: [
                    i(
                      "div",
                      {
                        class: "grow",
                        children: [
                          i(
                            "div",
                            {
                              class: "small muted",
                              children: "Lab dips for dyeing on",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "h2",
                            {
                              class: "daytitle",
                              style: { fontSize: "22px" },
                              children: I(p, "dddd dd-mmm-yyyy"),
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              class: "row wrap gap12 mt8 small",
                              children: [
                                i(
                                  "span",
                                  {
                                    children: [
                                      "Due ",
                                      i(
                                        "b",
                                        { children: I(o.labBy, "ddd dd-mmm") },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "span",
                                  { class: "badge good", children: ["OK ", t] },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "span",
                                  {
                                    class: "badge crit",
                                    children: ["Not OK ", g],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "span",
                                  {
                                    children: [
                                      i(
                                        "b",
                                        { children: f.length },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      " to do",
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                                m &&
                                  i(
                                    "span",
                                    { class: "badge crit", children: "Late" },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              class: "mt8",
                              style: { maxWidth: "460px" },
                              children: i(
                                ki,
                                {
                                  v: l.length ? (t + g) / l.length : 0,
                                  kind:
                                    f.length === 0 && g === 0
                                      ? "good"
                                      : m
                                        ? "crit"
                                        : "",
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      {
                        class: "col",
                        style: { alignItems: "flex-end" },
                        children: i(
                          x,
                          {
                            href: `/api/export/day/${p}/labdip.xlsx`,
                            kind: "primary",
                            children: "Lab dip sheet",
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              g > 0 &&
                i(
                  "div",
                  {
                    class: "mt12",
                    children: i(
                      V,
                      {
                        kind: "warn",
                        children: [
                          g,
                          " lab dip",
                          g > 1 ? "s" : "",
                          " not OK - the dye house sees it on the lot. Redo before dyeing or the planner holds the lot.",
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "toolbar",
            children: [
              i(
                pi,
                {
                  value: n,
                  onChange: v,
                  options: [
                    ["todo", `To do (${f.length})`],
                    ["ok", "OK"],
                    ["not", "Not OK"],
                    ["all", "All"],
                  ],
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "input",
                {
                  class: "input",
                  style: { width: "220px" },
                  placeholder: "Find lot / colour / ID",
                  value: c,
                  onInput: (J) => d(J.target.value),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        b && i(ProductionResults,{scope:"lab",query:c,status:n,renderLot:(hit,refresh)=>i(MatchedLot,{hit,scope:"lab",user:a,refresh})}),
        !b && w.length === 0 &&
          i(
            S,
            {
              title:
                n === "todo"
                  ? "Every lab dip of this day is done"
                  : "No lots here",
            },
            void 0,
            !1,
            void 0,
            this,
          ),
        i(
          "div",
          {
            class: "lots-grid",
            children: w.map((J) =>
              i(
                bo,
                { l: J, day: p, canEdit: h&&!J.lotMakingLocked, canExempt: !J.lotMakingLocked&&a.role === "lab", onSaved: r },
                J.ref,
                !1,
                void 0,
                this,
              ),
            ),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function bo({ l: p, day: a, canEdit: o, canExempt, onSaved: r }) {
  let n = u(),
    [v, c] = Z(p.labNote || ""),
    [d, h] = Z(!1);
  s(() => c(p.labNote || ""), [p.labNote]);
  let l = async (t, g = v) => {
      h(!0);
      let m = await L("/api/stages/lab", {
        day: a,
        ref: p.ref,
        status: t,
        note: g,
      });
      if ((h(!1), m.ok)) r();
      else n(m.error, "err");
    },
    f = p.lab === "OK" ? "st-ok" : p.lab === "NOTOK" ? "st-no" : "";
  return i(
    "div",
    {
      class: `card lotcard ${f}`,
      children: [
        i(
          "div",
          {
            class: "row",
            children: [
              i(
                "div",
                {
                  class: "grow",
                  children: i(
                    "div",
                    {
                      class: "row gap8",
                      children: [
                        i(
                          ri,
                          { name: p.shade, seq: p.seq },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                        i(
                          "b",
                          { style: { fontSize: "15px" }, children: p.colour },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      ],
                    },
                    void 0,
                    !0,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "div",
                { class: "bold num", children: [R(p.kg), " kg"] },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        p.swatch && i(Wi, { text: p.swatch }),
        p.standards && i(ShadeRecords,{standards:p.standards}),
        i(
          "div",
          {
            class: "kv",
            children: [
              i(
                "span",
                { class: "k", children: "Customer" },
                void 0,
                !1,
                void 0,
                this,
              ),
              i("span", { children: p.cust }, void 0, !1, void 0, this),
              i(
                "span",
                { class: "k", children: "Fabric" },
                void 0,
                !1,
                void 0,
                this,
              ),
              i("span", { children: p.fabric }, void 0, !1, void 0, this),
              i(
                "span",
                { class: "k", children: "Lot no." },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "span",
                {
                  class: "bold",
                  children:
                    p.manualLot ||
                    i(
                      "span",
                      { class: "muted", children: "not made yet" },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "span",
                { class: "k", children: "Lot ref" },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "span",
                {
                  class: "small",
                  children: [p.ref, " - ", p.mc, " B", p.batch],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "span",
                { class: "k", children: "Order IDs" },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "span",
                { class: "small", children: p.ids },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        o
          ? i(
              X,
              {
                children: [
                  i(
                    "div",
                    {
                      class: "stbtns two",
                      children: [
                        i(
                          "button",
                          {
                            type: "button",
                            class: `stbtn ok ${p.lab === "OK" ? "on" : ""}`,
                            disabled: d,
                            onClick: () => l(p.lab === "OK" ? "" : "OK"),
                            children: [
                              i(F, { n: "check" }, void 0, !1, void 0, this),
                              "Lab dip OK",
                            ],
                          },
                          void 0,
                          !0,
                          void 0,
                          this,
                        ),
                        i(
                          "button",
                          {
                            type: "button",
                            class: `stbtn no ${p.lab === "NOTOK" ? "on" : ""}`,
                            disabled: d,
                            onClick: () => l(p.lab === "NOTOK" ? "" : "NOTOK"),
                            children: [
                              i(F, { n: "x" }, void 0, !1, void 0, this),
                              "Not OK",
                            ],
                          },
                          void 0,
                          !0,
                          void 0,
                          this,
                        ),
                      ],
                    },
                    void 0,
                    !0,
                    void 0,
                    this,
                  ),
                  canExempt && i("div",{class:"row wrap gap8",children:[
                    i("label",{class:"col gap4",children:["Verified Lab exemption reference",
                      i("input",{class:"input",value:v,maxLength:500,onInput:t=>c(t.target.value)})]}),
                    i("button",{type:"button",class:"btn outline",disabled:d || (p.lab!=="EXEMPT" && v.trim().length<8),
                      onClick:()=>l(p.lab==="EXEMPT"?"":"EXEMPT",v),
                      children:p.lab==="EXEMPT"?"Withdraw exemption":"Record exemption"})
                  ]}),
                  (p.lab === "NOTOK" || (!canExempt && v)) &&
                    i(
                      "input",
                      {
                        class: "input",
                        placeholder: "What is not OK / redo by",
                        value: v,
                        onInput: (t) => c(t.target.value),
                        onBlur: () =>
                          p.lab && v !== (p.labNote || "") && l(p.lab, v),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  i(
                    "div",
                    {
                      class: "tiny muted",
                      children:
                        p.lab && p.lBy
                          ? `${p.lab === "EXEMPT" ? "Verified exemption" : p.lab === "OK" ? "OK" : "Not OK"} - ${p.lBy}`
                          : "",
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            )
          : i(
              "div",
              {
                children: [
                  p.lab
                    ? i(
                        M,
                        {
                          kind: p.lab === "OK" ? "good" : "crit",
                          children:
                            p.lab === "EXEMPT" ? "Verified exemption" : p.lab === "OK" ? "Lab dip OK" : "Lab dip not OK",
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      )
                    : i(
                        "span",
                        { class: "muted small", children: "Not done yet" },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                  p.labNote &&
                    i(
                      "span",
                      { class: "small", children: [" ", p.labNote] },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function Ea({ user: p, route }) {
  const focus=route.q.get("q")||"", first=route.q.get("status")==="done"?"done":"ready";
  const toast=u(), ask=vi(), {data:r,reload,error}=B("/api/finishing");
  const [tab,setTab]=Z(first),[find,setFind]=Z(focus),[open,setOpen]=Z(null);
  const canEdit=p.role==="planner"||p.role==="finishing";
  s(()=>{setFind(focus);setTab(first);},[focus,first]);
  if(!r)return error?i(PlanRequestError,{message:error,retry:reload}):i(T,{});
  const takeBack=async lot=>{
    if(!(await ask({title:`Take back finishing of ${lot.ref}?`,yes:"Take back",text:"The lot goes back to the waiting list. A metres-short re-dye made from it is removed if it is not issued yet."})))return;
    const result=await L("/api/finishing/set",{day:lot.day,ref:lot.ref,clear:true});
    toast(result.ok?"Taken back":result.error,result.ok?"ok":"err");
    await reload();C();
  };
  return i("div",{children:[
    canEdit&&i(DepartmentFileBack,{kind:"finishing",reload}),
    r.settled?.length?i("details",{class:"card pad mb12",children:[i("summary",{children:`${r.settled.length} historical lots have ERP closure or delivery evidence`}),i("p",{class:"small",children:"The original finishing date remains unknown."}),
      i("div",{class:"tablewrap",style:{maxHeight:"360px"},children:i("table",{class:"t small",children:[i("thead",{children:i("tr",{children:["Lot","Fabric","Colour","Order IDs","KG","Dyed on","ERP evidence"].map(x=>i("th",{class:x==="KG"?"n":"",children:x},x))})}),
        i("tbody",{children:r.settled.map(x=>i("tr",{children:[i("td",{children:x.manualLot||x.ref}),i("td",{children:x.fabric}),i("td",{children:x.colour}),i("td",{children:x.ids}),i("td",{class:"n",children:P(x.kg,1)}),i("td",{class:"nowrap",children:x.dyedOn?I(x.dyedOn,"dd-mmm"):""}),i("td",{children:x.how+(x.on?" "+I(x.on,"dd-mmm"):"")})]},x.day+":"+x.ref))})]})})]}):null,
    r.review?.length?i(ClosingReview,{rows:r.review,canEdit,request:L,notify:toast,reload}):null,
    i(FinishingReport,{data:r,today:ii(),Modal:Xi,Shade:ri,Button:U,Tabs:pi,Table:j,Excel:x,canEdit,find,onFind:setFind,tab,onTab:setTab,onByOrder:setOpen,onTakeBack:takeBack,formatDate:I,request:L,notify:toast,reload:async()=>{await reload();C();}}),
    open&&i(FinishLotDialog,{x:open,tol:r.shortTol,onClose:()=>setOpen(null),onSaved:()=>{setOpen(null);reload();}})
  ]});
}
function fo({ x: p, tol: a, onClose: o, onSaved: r, onByOrder }) {
  let n = u(),
    [v, c] = Z(I(ii(), "iso")),
    [d, h] = Z(p.plannedMtr ? String(p.plannedMtr) : ""),
    [l, f] = Z(""),
    [t, g] = Z(!1),
    m = Number(d),
    b = p.plannedMtr > 0 && d !== "" && m < p.plannedMtr * (1 - a),
    w = b ? Math.round((p.plannedMtr - m) * 10) / 10 : 0,
    J = async () => {
      g(!0);
      let e = await L("/api/finishing/set", {
        day: p.day,
        ref: p.ref,
        finishedOn: li(v),
        mtr: d,
        note: l,
      });
      if ((g(!1), e.ok))
        n(
          e.short
            ? `Finished. ${P(e.short.mtr, 1)} m short - a re-dye of ${R(e.short.kg)} kg is planned first.`
            : e.coverageReview ? "Finished with metres short. Planning decides the re-dye on the Re-dye page." : "Finished.",
          "ok",
          8000,
        ),
          C(),
          r();
      else n(e.error, "err");
    };
  return i(
    Xi,
    {
      title: `Finished - lot ${p.manualLot || p.ref}`,
      onClose: o,
      footer: i(
        X,
        {
          children: [
            i(U, { onClick: o, children: "Cancel" }, void 0, !1, void 0, this),
            i(
              U,
              {
                kind: "primary",
                onClick: J,
                disabled: t,
                children: t ? "Saving..." : "Save",
              },
              void 0,
              !1,
              void 0,
              this,
            ),
          ],
        },
        void 0,
        !0,
        void 0,
        this,
      ),
      children: i(
        "div",
        {
          class: "col gap12",
          children: [
            i(
              "div",
              {
                class: "ink2",
                children: [
                  p.colour,
                  " - ",
                  p.fabric,
                  " - ",
                  R(p.kg),
                  " kg dyed ",
                  I(p.day, "ddd dd-mmm"),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
            i(
              N,
              {
                label: "Finished on",
                children: i(
                  "input",
                  {
                    class: "input",
                    type: "date",
                    max: todayISO(),
                    value: v,
                    onInput: (e) => c(e.target.value),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            i(
              N,
              {
                label: p.plannedMtr
                  ? `Metres got (planned ${P(p.plannedMtr, 1)} m)`
                  : "Metres got (optional - kg order)",
                children: i(
                  "input",
                  {
                    class: "input",
                    inputMode: "decimal",
                    value: d,
                    onInput: (e) => h(e.target.value.replace(/[^\d.]/g, "")),
                    autoFocus: !0,
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            b &&
              i(
                V,
                {
                  kind: "warn",
                  children: [
                    P(w, 1),
                    " m short (",
                    Math.round((w / p.plannedMtr) * 1000) / 10,
                    "%). Only this shortfall is re-dyed: it goes on the re-dye list and is planned first.",
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            i(
              N,
              {
                label: "Note (optional)",
                children: i(
                  "input",
                  {
                    class: "input",
                    value: l,
                    onInput: (e) => f(e.target.value),
                    placeholder: "e.g. heavy quality, shrinkage",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            onByOrder&&i(U,{size:"sm",kind:"ghost",onClick:onByOrder,children:"Hold, Closed, Re-process or per order? Finish order by order"}),
          ],
        },
        void 0,
        !0,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
var xp = {
    made: ["good", "Lot made"],
    reserved: ["warn", "Reserved · lot making pending"],
    hand: ["good", "Fabric in hand"],
    jobwork: ["good", "Party greige"],
    ok: ["good", "In stock"],
    short: ["crit", "May be short"],
    none: ["", "Not in report"],
    verify: ["warn", "Verify stock"],
  },
  wo = ({ s: p, info: a }) =>
    xp[p]
      ? i(
          M,
          { kind: xp[p][0], title: a || "", children: xp[p][1] },
          void 0,
          !1,
          void 0,
          this,
        )
      : i(
          "span",
          { class: "muted small", children: "-" },
          void 0,
          !1,
          void 0,
          this,
        );
function StockReportDetails({report,sources=[],unit}) {
  return i("details",{class:"clean-details",children:[i("summary",{children:"Stock report details"}),i("div",{class:"col gap8",children:[unit&&i("div",{class:"small muted",children:"Configured stock: "+unit}),...sources.map(x=>i("div",{class:"small",children:[i("strong",{children:x.unit+": "}),x.included?"Verified source":compactStockMessage(x.error)||"Not ready"]},x.unit)),i($p,{rep:report,user:{role:"viewer"},compact:true})]})]});
}
function IssueReviewStatus({issue:m,direct,blocked,missingStock,shortStock,heldStock,total}) {
  const st=issueStatus(m), needs=st.blocked||st.stale||(direct&&st.stockPending);
  return i("div",{class:"clean-status col gap8",children:[
    needs&&i("section",{class:"clean-alert",role:"status",children:[i(F,{n:"alert"}),i("div",{class:"grow",children:[i("strong",{children:st.blocked?"Production verification required":st.stockPending?"Stock needs updating":"Re-plan required"}),i("div",{class:"small",children:st.primary}),st.stale&&(st.blocked||st.stockPending)&&i("div",{class:"small muted",children:"Re-plan after correcting the inputs."})]}),(st.blocked||st.stockPending)&&i("a",{class:"btn outline small",href:st.route,children:st.label})]}),
    direct&&blocked>0&&i("section",{class:"clean-review-actions",children:[i("div",{class:"grow",children:[i("strong",{children:st.stockPending||st.stale?"Saved stock review":"Stock review"}),i("div",{class:"small muted",children:[`${total-blocked} ready · ${missingStock} unmatched · ${shortStock} short`,heldStock?` · ${heldStock} held`:""]})]}),i("div",{class:"clean-action-row",children:[missingStock>0&&i("a",{class:"btn outline small",href:"/tools/fabric-mapping?scope=issue",children:"Match fabrics"}),shortStock>0&&i("a",{class:"btn outline small",href:"#/greige/short",children:"Greige shortage"})]})]}),
    i("details",{class:"clean-details",children:[i("summary",{children:"Verification details"}),i("div",{class:"col gap8",children:[...st.details.map(text=>i("div",{class:"small muted",children:text},text)),m.partialError&&i("div",{class:"small muted",children:m.partialError}),i(StockReportDetails,{report:m.greigeReport,sources:m.stockSources||[],unit:m.stockUnit})]})]})
  ]});
}
function ir({ user: p, route }) {
  const filter=["ready","unmatched","stockshort","heldstock"].find(value=>value===route.q.get("material"))||"all";
  let a = u(),
    o = vi(),
    { data: r, error: requestError, reload: retry } = B("/api/issue"),
    [n, v] = Z(filter),
    [c, d] = Z(""),
    [h, l] = Z(null),
    [f, t] = Z(null),
    [arrangement,setArrangement] = Z(""),
    g = p.role === "planner";
  s(()=>v(filter),[filter]);
  if (!r) return requestError ? i(PlanRequestError,{message:requestError,retry}) : i(T, {});
  if (!r.issue && (r.draft || r.productionAction)) {
    const action=r.productionAction;
    const opening=action?.kind==="opening", stock=action?.kind==="stock";
    return i("section",{class:"card pad col gap8",children:[
      i("h2",{children:"Issue Plan"}),i("p",{role:"status",children:action?.message||"Generate the plan to review lots."}),
      i("a",{class:"btn outline small",href:opening?"/imports/job-cards-opening":stock?"/imports/greige-stock-u2":"#/nath",children:opening?"Update Job Cards":stock?"Update Stock":"Planning Data"}),
      r.draft&&i(FixedDateTable,{list:r.draft.fixedDateConflicts,canEdit:g,onChanged:retry})
    ]});
  }
  let m = r.issue;
  if (!m)
    return i(
      S,
      {
        icon: "issue",
        title: "No plan yet",
        children: nathSession ? "Re-plan on Today first (it takes the orders from NathColor)." : "Import the ERP files on Today first.",
      },
      void 0,
      !1,
      void 0,
      this,
    );
  let b = m.rows,
    w = b.filter((A) => A.stock === "short").length,
    J = b.filter((A) => A.stock === "made").length,
    direct = !!m.stockVerifiedMode,
    blocked = b.filter(A => A.mark !== "OK").length,
    missingStock = b.filter(A => A.mark !== "OK" && A.tick !== "NO" && A.mappingRequired===true).length,
    heldStock = b.filter(A => A.tick === "NO").length,
    shortStock = b.filter(A => A.mark !== "OK" && A.tick !== "NO" && A.stock === "short").length,
    tk = !!m.greigeTick,
    tkEdit = tk && g && !m.issued,
    e = b.filter(
      (A) =>
        n === "all" ||
        (n === "short" && A.stock === "short") ||
        (n === "notready" && (direct ? A.mark !== "OK" : A.mark === "NO")) ||
        (n === "ready" && A.mark === "OK") ||
        (n === "unmatched" && A.mark !== "OK" && A.tick !== "NO" && A.mappingRequired===true) ||
        (n === "stockshort" && A.mark !== "OK" && A.tick !== "NO" && A.stock === "short") ||
        (n === "heldstock" && A.tick === "NO") ||
        (n === "nomark" && A.mark === "") ||
        (n === "lab" && A.labdip === "NEEDED"),
    ),
    k = [];
  for (let A of e) {
    let Y = k[k.length - 1];
    if (!Y || Y.mc !== A.mc) k.push((Y = { mc: A.mc, rows: [] }));
    Y.rows.push(A);
  }
  let $ = async () => {
      d("Re-planning...");
      let A = await L("/api/issue/replan", {});
      if ((d(""), A.ok)) a("Plan refreshed", "ok");
      else a(A.error, "err");
      C();
    },
    z = async (readyOnly = false, conditional = false) => {
      if (m.stale || m.productionReady===false) return a("Refresh the plan or resolve production readiness first.","warn");
      // 1.5.0: the server asks first - old ERP pendency (v10.2), lots greige NOT READY (hold + plan again), lots without a mark
      if (readyOnly && !(await o({title:"Issue ready lots?",text:`Issue ${m.partialReady} verified lots (${R(m.partialReadyKg)} kg) for this date. ${b.length-m.partialReady} lots remain unissued, including any linked orders/backers. The issued date is frozen and remaining demand stays available for future planning.`,yes:"Issue ready lots"}))) return;
      if (conditional && !(await o({title:"Conditionally issue lots?",text:"Store must verify receipt of the shortage before Dyehouse can start.",yes:"Issue with instructions"}))) return;
      let q = { reviewToken: m.reviewToken, ...(readyOnly ? {readyOnly:true} : {}),
        ...(conditional ? {conditional:true,arrangement:arrangement.trim()} : {}) };
      for (let n9 = 0; n9 < 4; n9++) {
        d(direct && blocked && !readyOnly && !conditional ? "Preparing plan..." : "Issuing...");
        let A = await L("/api/issue/go", q);
        if ((d(""), !A.ok)) { C(); return a(A.error, "err", 9000); }
        if (A.ask) {
          let yes = await o({
            title:
              A.ask === "old"
                ? direct ? "Verify saved ERP data" : "Old ERP pendency"
                : A.ask === "notready"
                  ? "Greige NOT READY"
                  : "Lots without a greige mark",
            text: A.message,
            yes:
              A.ask === "notready"
                ? direct ? "Hold & prepare plan" : "Hold them and plan the day again"
                : A.ask === "old" && direct ? "Verify and continue" : "Issue anyway",
            danger: A.ask !== "blank",
          });
          if (!yes) return;
          if (A.ask === "old") q.okOld = !0;
          else if (A.ask === "notready") q.replan = !0;
          else q.okBlank = !0;
          continue;
        }
        if (A.replanned && !A.issued) {
          a(A.message, "", 14000), C();
          return;
        }
        l(A), C();
        return;
      }
    },
    gt = async (A) => {
      // tap: no mark -> GREIGE OK -> NOT READY -> no mark
      let nx = direct ? (A.tick === "NO" ? "" : "NO") : A.tick === "" ? "OK" : A.tick === "OK" ? "NO" : "";
      let W = await L("/api/issue/tick", { ref: A.ref, mark: nx, reviewToken: m.reviewToken });
      if (!W.ok) a(W.error, "err", 8000);
      C();
    },
    ga = async () => {
      d("Ticking...");
      let W = await L("/api/issue/allok", { reviewToken: m.reviewToken });
      if ((d(""), !W.ok)) { C(); return a(W.error, "err", 8000); }
      if (W.stockVerifiedMode) { C(); return a(`${W.notReady} lots need stock verification.`, "", 6000); }
      let n2 = W.ticked;
      if (
        W.notReady > 0 &&
        (await o({
          title: "Greige there after all?",
          text: `${W.ticked} lots ticked greige OK.

${W.notReady} lots are NOT READY by the greige stock report.

Tick them too = their greige is there - they are issued with the day.
Cancel = they stay NOT READY - at ISSUE PLAN their order lines go on hold and the day is planned again.`,
          yes: "Tick them too",
        }))
      ) {
        let K = await L("/api/issue/allok", { includeShort: !0, reviewToken: W.issue?.reviewToken });
        if (!K.ok) { C(); return a(K.error, "err", 8000); }
        n2 += K.ticked;
      }
      a(`${n2} lot${n2 === 1 ? "" : "s"} ticked greige OK`, "ok"), C();
    },
    y = async () => {
      if (
        !(await o({
          title: "Take back the last issue?",
          danger: !0,
          yes: "Take it back",
          text: `${m.lastIssued ? I(m.lastIssued.day, "dddd dd-mmm") : "The last day"} goes back into the plan. Its tracker rows are removed.
Tell the dye house not to use the plan of that day.

Only possible while the dye house has not closed anything of it.`,
        }))
      )
        return;
      d("Taking back...");
      let Y = await L("/api/issue/undo", { day: m.lastIssued?.day, issuedAt: m.lastIssued?.at });
      if ((d(""), Y.ok))
        a(
          `Issue of ${I(Y.day, "ddd dd-mmm")} taken back (${Y.rows} tracker rows removed).`,
          "ok",
        );
      else a(Y.error, "err", 8000);
      C();
    };
  if (m.automaticIssue) return i(IssuePlan, {
    issue:m, canEdit:g&&!m.filtered, request:L, reload:retry, notify:C,
    HoldLines:Hi, Swatch:po, Drawer:wi,
    date:day=>I(day,"dddd dd-mmm-yyyy"), shortDate:day=>I(day,"dd-mmm-yyyy"),
    undo:m.canUndoLast ? y : undefined, undoBusy:!!c,
    fixedDates:i(FixedDateTable,{list:m.fixedDateConflicts,canEdit:g&&!m.issued,onChanged:retry}),
  });
  return i(
    "div",
    {
      class: "issue-workspace",
      children: [
        i(OpeningWorkloadReview,{data:m}),i(FixedDateTable,{list:r.draft?.fixedDateConflicts||m.fixedDateConflicts||[],canEdit:g&&!m.issued,onChanged:retry}),
        i(
          "div",
          {
            class: "card pad mb12",
            children: [
              i(
                "div",
                {
                  class: "row wrap gap16",
                  children: [
                    i(
                      "div",
                      {
                        class: "grow",
                        children: [
                          i(
                            "div",
                            {
                              class: "small muted",
                              children: [
                                "Day to issue",
                                m.leadDays
                                  ? ` - ${m.leadDays} working days ahead of dyeing`
                                  : "",
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                          i(
                            "h2",
                            {
                              style: { fontSize: "22px" },
                              children: I(m.day, "dddd dd-mmm-yyyy"),
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          m.greigeBy
                            ? i(
                                "div",
                                {
                                  class: "small ink2 mt8",
                                  children: [
                                    "Lots made by ",
                                    i(
                                      "b",
                                      { children: I(m.greigeBy, "ddd dd-mmm") },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    " - lab dips by ",
                                    i(
                                      "b",
                                      { children: I(m.labBy, "ddd dd-mmm") },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    " - dyeing ",
                                    i(
                                      "b",
                                      { children: I(m.day, "ddd dd-mmm") },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              )
                            : null,
                          i(
                            "div",
                            {
                              class: "row wrap mt8 gap12 small",
                              children: [
                                i(
                                  "span",
                                  {
                                    children: [
                                      i(
                                        "b",
                                        { children: b.length },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      " lots",
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "span",
                                  {
                                    children: [
                                      i(
                                        "b",
                                        { children: R(m.kg) },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      " kg",
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "span",
                                  {
                                    children: [
                                      i(
                                        "b",
                                        { children: m.stageRows },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      " order lines",
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "span",
                                  {
                                    children: [
                                      "lab dip ",
                                      i(
                                        "b",
                                        { children: m.nLab },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                                tk &&
                                  i("span", {
                                    class: "muted",
                                    children: direct ? `${m.nOk} ready · ${blocked} not verified` : `greige: ${m.nTick} ticked, ${m.nMadeAuto} lot made, ${m.nAutoOk} OK by stock report, ${m.nNo} NOT READY, ${m.nBlank} no mark`,
                                  }),
                                !tk &&
                                  J > 0 &&
                                  i(
                                    "span",
                                    {
                                      children: [
                                        i(
                                          "b",
                                          { children: J },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        " lot made (open jobcards)",
                                      ],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                                !tk &&
                                  w > 0 &&
                                  i(
                                    M,
                                    {
                                      kind: "crit",
                                      children: [w, " may be short"],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    g &&
                      i(
                        "div",
                        {
                          class: "row wrap",
                          children: [
                            tkEdit && !direct &&
                              i(U, {
                                icon: "check",
                                onClick: ga,
                                disabled: !!c || !b.length,
                                children: "All greige OK",
                              }),
                            i(
                              U,
                              {
                                icon: "refresh",
                                onClick: $,
                                disabled: !!c,
                                children: "Re-plan",
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            !(m.stale || m.productionReady===false) && i(
                              U,
                              {
                                kind: direct && blocked && m.partialReady ? "" : "primary big",
                                icon: "play",
                                onClick: () => z(false),
                                disabled: !!c || m.issued || !b.length || m.stale || m.productionReady===false,
                                children: c || (direct && blocked ? "Hold & re-plan" : "Issue plan"),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            direct && blocked > 0 && m.partialReady > 0 && !m.stale && m.productionReady!==false && i(U, {
                              kind:"primary big", icon:"play", onClick:()=>z(true), disabled:!!c || m.issued || m.stale || m.productionReady===false,
                              children:`Issue ready (${m.partialReady})`,
                            }),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "mt12 col gap8",
                  children: [
                    g && !m.issued && !m.stale && m.productionReady!==false && m.conditionalLots>0 &&
                      i("details",{class:"clean-details",children:[
                        i("summary",{children:`Conditional issue available for ${m.conditionalLots} stock-short lot(s)`}),
                        i(N,{label:"Material arrangement instructions",children:i("textarea",{class:"input",maxLength:500,value:arrangement,onInput:event=>setArrangement(event.target.value)})}),
                        i(U,{kind:"primary",disabled:!!c || !arrangement.trim(),onClick:()=>z(false,true),children:"Issue with material shortage"})
                      ]}),
                    g && !m.issued && m.nominalLots>0 &&
                      i("p",{class:"small muted",children:`${m.nominalLots} lot(s) use nominal machine slots. Verify shift and cycle settings for production issue.`}),
                    m.issued &&
                      i(
                        V,
                        {
                          kind: "good",
                          children: [
                            I(m.day, "dddd dd-mmm"),
                            " is issued (",
                            gi(m.issuedInfo.at),
                            " by ",
                            m.issuedInfo.by,
                            "). The plan now starts the next working day - re-plan to see it.",
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                    !m.issued && i(IssueReviewStatus,{issue:m, direct, blocked, missingStock, shortStock, heldStock, total:b.length}),
                    !m.issued &&
                      tk && !direct &&
                      i(V, {
                        kind: "info",
                        children: [
                          "GREIGE: tap a lot's GREIGE cell to tick it yourself (\u2714 OK / \u2718 NOT READY) or click ",
                          i("b", { children: "\u2714 All greige OK" }),
                          ". Without your tick the greige stock report decides (lots of open jobcards: lot made). ",
                          i("b", { children: "NOT READY" }),
                          " lots put their order lines on hold and the day is planned again at ISSUE PLAN.",
                        ],
                      }),
                    !m.issued &&
                      !tk &&
                      i(
                        V,
                        {
                          kind: "info",
                          children: [
                            "Every lot goes to the greige store, with or without an open jobcard - they open the lots.",
                            w > 0
                              ? ` ${w} lot${w > 1 ? "s" : ""} may be short in the stock report: the greige store checks ${w > 1 ? "them" : "it"} first.`
                              : "",
                            " ",
                            "No greige: they mark ",
                            i(
                              "b",
                              { children: "Greige short" },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            " at lot making, and only then the order lines go on hold.",
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "toolbar",
            children: [
              i(
                pi,
                {
                  value: n,
                  onChange: v,
                  options: direct ? [["all","All lots"],["ready",`Ready (${b.length-blocked})`],...(missingStock ? [["unmatched",`Not matched (${missingStock})`]] : []),...(shortStock ? [["stockshort",`Short stock (${shortStock})`]] : []),...(heldStock ? [["heldstock",`Held (${heldStock})`]] : []),["notready",`Not verified (${blocked})`],["lab","Lab dip needed"]] : tk
                    ? [
                        ["all", "All lots"],
                        ["notready", `Not ready (${m.nNo})`],
                        ["nomark", `No mark (${m.nBlank})`],
                        ["lab", "Lab dip needed"],
                      ]
                    : [
                        ["all", "All lots"],
                        ["short", `May be short (${w})`],
                        ["lab", "Lab dip needed"],
                      ],
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i("div", { class: "grow" }, void 0, !1, void 0, this),
              m.lastIssued && m.canUndoLast!==false &&
                g &&
                i(
                  U,
                  {
                    size: "sm",
                    kind: "ghost",
                    icon: "undo",
                    onClick: y,
                    disabled: !!c,
                    children: [
                      "Undo last issue (",
                      I(m.lastIssued.day, "dd-mmm"),
                      ")",
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
              m.lastIssued &&
                i(
                  x,
                  {
                    href: `/api/export/day/${m.lastIssued.day}/pack.xlsx`,
                    children: "Last issued day (Excel)",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        k.length === 0 &&
          i(S, { title: "No lots to show" }, void 0, !1, void 0, this),
        k.map((A) =>
          i(
            "div",
            {
              class: "mcgroup",
              children: [
                i(
                  "div",
                  {
                    class: "hd",
                    children: [
                      i(
                        "span",
                        { class: "mc", children: A.mc },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      i(
                        "span",
                        {
                          class: "muted small",
                          children: [
                            A.rows.length,
                            " lots - ",
                            R(A.rows.reduce((Y, W) => Y + W.kg, 0)),
                            " kg",
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
                i(
                  "div",
                  {
                    class: "card",
                    children: i(
                      "div",
                      {
                        class: "tablewrap",
                        children: i(
                          "table",
                          {
                            class: "t",
                            children: [
                              i(
                                "thead",
                                {
                                  children: i(
                                    "tr",
                                    {
                                      children: [
                                        i(
                                          "th",
                                          { children: "Batch" },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "th",
                                          { children: "Lot ref" },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "th",
                                          { children: "Colour / customer" },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "th",
                                          { children: "Fabric / article" },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "th",
                                          { class: "n", children: "Kg" },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        tk && i("th", { children: direct ? "Hold" : "Greige OK?" }),
                                        i(
                                          "th",
                                          { children: "Stock report" },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "th",
                                          { children: "Order IDs" },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "th",
                                          { children: "Manual lot nos." },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "th",
                                          { children: "Req. by" },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "th",
                                          { children: "Lab dip" },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i("th", {}, void 0, !1, void 0, this),
                                      ],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                              i(
                                "tbody",
                                {
                                  children: A.rows.map((Y) =>
                                    i(
                                      "tr",
                                      {
                                        class: (tk ? Y.mark === "NO" : Y.stock === "short")
                                          ? "row-flag"
                                          : "",
                                        children: [
                                          i(
                                            "td",
                                            {
                                              class: "num",
                                              children: ["B", Y.batch],
                                            },
                                            void 0,
                                            !0,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "td",
                                            {
                                              class: "nowrap bold",
                                              children: Y.ref,
                                            },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "td",
                                            {
                                              style: {
                                                minWidth: "200px",
                                                maxWidth: "280px",
                                              },
                                              children: [
                                                i(
                                                  "div",
                                                  {
                                                    class: "row gap4",
                                                    children: [
                                                      i(
                                                        ri,
                                                        {
                                                          name: Y.shade,
                                                          seq: Y.seq,
                                                        },
                                                        void 0,
                                                        !1,
                                                        void 0,
                                                        this,
                                                      ),
                                                      i(
                                                        "b",
                                                        {
                                                          class: "ellipsis",
                                                          children: Y.colour,
                                                        },
                                                        void 0,
                                                        !1,
                                                        void 0,
                                                        this,
                                                      ),
                                                    ],
                                                  },
                                                  void 0,
                                                  !0,
                                                  void 0,
                                                  this,
                                                ),
                                                i(
                                                  "div",
                                                  {
                                                    class:
                                                      "small muted ellipsis",
                                                    title: Y.cust,
                                                    children: Y.cust,
                                                  },
                                                  void 0,
                                                  !1,
                                                  void 0,
                                                  this,
                                                ),
                                                (Y.kind || Y.swatch) &&
                                                  i(
                                                    "div",
                                                    {
                                                      class:
                                                        "row wrap gap4 mt8",
                                                      children: [
                                                        i(
                                                          Ai,
                                                          { r: Y, short: !0 },
                                                          void 0,
                                                          !1,
                                                          void 0,
                                                          this,
                                                        ),
                                                        i(
                                                          Wi,
                                                          {
                                                            text: Y.swatch,
                                                            small: !0,
                                                          },
                                                          void 0,
                                                          !1,
                                                          void 0,
                                                          this,
                                                        ),
                                                      ],
                                                    },
                                                    void 0,
                                                    !0,
                                                    void 0,
                                                    this,
                                                  ),
                                              ],
                                            },
                                            void 0,
                                            !0,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "td",
                                            {
                                              class: "wrap",
                                              children: i(
                                                "div",
                                                {
                                                  class: "clamp",
                                                  children: Y.fabric,
                                                },
                                                void 0,
                                                !1,
                                                void 0,
                                                this,
                                              ),
                                            },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "td",
                                            {
                                              class: "n",
                                              children: [
                                                R(Y.kg),
                                                Y.note &&
                                                  i(
                                                    "div",
                                                    {
                                                      children: i(
                                                        M,
                                                        {
                                                          kind: "warn",
                                                          children: Y.note,
                                                        },
                                                        void 0,
                                                        !1,
                                                        void 0,
                                                        this,
                                                      ),
                                                    },
                                                    void 0,
                                                    !1,
                                                    void 0,
                                                    this,
                                                  ),
                                              ],
                                            },
                                            void 0,
                                            !0,
                                            void 0,
                                            this,
                                          ),
                                          tk &&
                                            i("td", {
                                              class: "nowrap",
                                              children: i("button", {
                                                type: "button",
                                                class: `gtick ${Y.tick === "OK" ? "ok" : Y.tick === "NO" ? "no" : Y.mark === "OK" ? "auto-ok" : Y.mark === "NO" ? "auto-no" : ""}`,
                                                disabled: !tkEdit || !Y.keys || !!c || (direct && Y.isBk && Y.tick !== "NO"),
                                                title: !Y.keys
                                                  ? "No new greige (carried / re-dye)"
                                                  : direct ? "Hold or clear manual hold mark; stock is always checked" : "Tap: GREIGE OK - NOT READY - no mark",
                                                onClick: () => gt(Y),
                                                children:
                                                  direct ? (Y.tick === "NO" ? "Clear hold" : "Hold") : Y.tick === "OK"
                                                    ? "\u2714 OK"
                                                    : Y.tick === "NO"
                                                      ? "\u2718 NOT READY"
                                                      : Y.mark === "NO"
                                                        ? "NOT READY?"
                                                        : Y.mark === "OK"
                                                          ? "(OK)"
                                                          : "tick",
                                              }),
                                            }),
                                          i(
                                            "td",
                                            {
                                              style: { minWidth: "130px" },
                                              children: [
                                                i(
                                                  wo,
                                                  {
                                                    s: direct && (!Y.stock || Y.stock === "none") && !Y.mappingRequired ? "verify" : Y.stock,
                                                    info: Y.markInfo,
                                                  },
                                                  void 0,
                                                  !1,
                                                  void 0,
                                                  this,
                                                ),
                                                Y.markInfo &&
                                                  (Y.markSrc === "opening" || Y.stock === "ok" ||
                                                    Y.stock === "short" || (direct && Y.stock === "none")) &&
                                                  i(
                                                    "div",
                                                    {
                                                      class: "markinfo",
                                                      title: Y.markInfo,
                                                      children:
                                                        Y.markInfo.replace(
                                                          /^(In stock|May be short) - /,
                                                          "",
                                                        ),
                                                    },
                                                    void 0,
                                                    !1,
                                                    void 0,
                                                    this,
                                                  ),
                                              ],
                                            },
                                            void 0,
                                            !0,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "td",
                                            {
                                              class: "ids",
                                              children: i(
                                                "div",
                                                {
                                                  class: "clamp",
                                                  children: Y.ids,
                                                },
                                                void 0,
                                                !1,
                                                void 0,
                                                this,
                                              ),
                                            },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "td",
                                            {
                                              class: "small",
                                              children: i(
                                                "div",
                                                {
                                                  class: "clamp",
                                                  children: Y.openLots,
                                                },
                                                void 0,
                                                !1,
                                                void 0,
                                                this,
                                              ),
                                            },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "td",
                                            {
                                              class: "nowrap",
                                              children: I(Y.req, "dd-mmm"),
                                            },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "td",
                                            {
                                              children:
                                                Y.labdip === "NEEDED"
                                                  ? i(
                                                      M,
                                                      {
                                                        kind: "info",
                                                        children: "Needed",
                                                      },
                                                      void 0,
                                                      !1,
                                                      void 0,
                                                      this,
                                                    )
                                                  : i(
                                                      "span",
                                                      {
                                                        class: "muted",
                                                        children: "-",
                                                      },
                                                      void 0,
                                                      !1,
                                                      void 0,
                                                      this,
                                                    ),
                                            },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "td",
                                            {
                                              children:
                                                g &&
                                                !Y.isBk &&
                                                !m.issued &&
                                                i(
                                                  U,
                                                  {
                                                    size: "sm",
                                                    kind: "ghost",
                                                    icon: "hold",
                                                    title:
                                                      "Hold the order lines of this lot",
                                                    onClick: () =>
                                                      t(Y.keys.split(", ")),
                                                  },
                                                  void 0,
                                                  !1,
                                                  void 0,
                                                  this,
                                                ),
                                            },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                        ],
                                      },
                                      void 0,
                                      !0,
                                      void 0,
                                      this,
                                    ),
                                  ),
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            ],
                          },
                          void 0,
                          !0,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
        ),
        f &&
          i(Hi, { ids: f, onClose: () => t(null) }, void 0, !1, void 0, this),
        h &&
          i(
            Xi,
            {
              title: `${I(h.day, "dddd dd-mmm")} issued`,
              onClose: () => l(null),
              footer: i(
                X,
                {
                  children: [
                    i(
                      U,
                      {
                        onClick: () => {
                          l(null), ci("/greige/make/" + h.day);
                        },
                        children: "Open lot making",
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      U,
                      {
                        kind: "primary",
                        onClick: () => {
                          l(null), ci("/today");
                        },
                        children: "Done",
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              children: i(
                "div",
                {
                  class: "col gap12",
                  children: [
                    i(
                      V,
                      {
                        kind: "good",
                        children: [
                          h.lots,
                          " lots, ",
                          R(h.kg),
                          " kg, ",
                          h.rows,
                          " order lines are frozen for ",
                          I(h.day, "ddd dd-mmm"),
                          h.deferred ? `. ${h.deferred} lots were not issued; remaining demand is retained.` : ". The plan now starts from the next working day.",
                          h.replanError ? ` Next plan needs refresh: ${h.replanError}` : "",
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      {
                        class: "ink2",
                        children: [
                          "The greige store opens the lots (",
                          i(
                            "b",
                            { children: "Lot making" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          "), the lab does the lab dips (",
                          i(
                            "b",
                            { children: "Lab dip" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          ") and the dye house closes the lots on the day (",
                          i(
                            "b",
                            { children: "Dye-house closing" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          ") - each on a phone / tablet. For printing or e-mail:",
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      {
                        class: "row wrap",
                        children: [
                          i(
                            x,
                            {
                              href: `/api/export/day/${h.day}/pack.xlsx`,
                              kind: "primary",
                              children:
                                "Day pack (machine plan, lab dip, closing sheet)",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            x,
                            {
                              href: `/api/export/day/${h.day}/machine.xlsx`,
                              children: "Machine plan",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            x,
                            {
                              href: `/api/export/day/${h.day}/lotmaking.xlsx`,
                              children: "Lot making sheet",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            x,
                            {
                              href: `/api/export/day/${h.day}/labdip.xlsx`,
                              children: "Lab dip list",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            x,
                            {
                              href: `/api/export/day/${h.day}/closing.xlsx`,
                              children: "Closing sheet",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            },
            void 0,
            !1,
            void 0,
            this,
          ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function pr({ user: p, route: a }) {
  let { data: o, error:loadError, reload } = B("/api/issued"),
    r = o ? o.days : null,
    n = Number(a.args[0]) || 0;
  if (!n && r && r.length) {
    let v = ii(),
      c = r.filter((h) => h.day <= v);
    n = (
      c.find((h) => h.day === v) ||
      c.find((h) => h.openLots > 0) ||
      c[0] ||
      r[r.length - 1]
    ).day;
  }
  Fi(n + "|" + (r ? r.length : 0));
  if (!r) return loadError?i(PlanRequestError,{message:loadError,retry:reload}):i(T,{});

  if (!r.length)
    return i(
      S,
      {
        icon: "closing",
        title: "Nothing issued yet",
        children: [
          "Issued lots appear here for production closing.",
          p.role === "planner" ? i("div",{class:"mt8",children:i(U,{kind:"primary",onClick:()=>ci("/issue"),children:"Open Issue Plan"})}) : null,
        ],
      },
      void 0,
      !0,
      void 0,
      this,
    );
  return i(
    "div",
    {
      children: [
        loadError&&i(PlanRequestError,{message:loadError,retry:reload}),
        i("label",{class:"row wrap mb12",children:["Issued date",i("select",{class:"input",value:String(n),onChange:event=>ci("/closings/"+event.target.value),
          children:[...(r.some(day=>day.day===n)?[]:[i("option",{value:String(n),children:I(n,"dddd dd-mmm-yyyy")},n)]),
            ...r.map(day=>i("option",{value:String(day.day),children:I(day.day,"dddd dd-mmm-yyyy")+(day.openLots>0?" · "+day.openLots+" lots open":"")},day.day))]})]}),
        n
          ? i(mo, { day: n, user: p, reasons: o.reasons, focus:a.q?.get("q")||"" }, n+":"+(a.q?.get("q")||""), !1, void 0, this)
          : null,
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function mo({ day: p, user: a, reasons: o, focus="" }) {
  let r = u(),
    n = vi(),
    { data: v, reload: c, error:loadError } = B("/api/issued/" + p, [p]),
    [d, h] = Z(focus?"ALL":$i.get("closing.mc", "ALL")),
    [l, f] = Z("all"),
    [t, g] = Z("lots"),
    [m, b] = Z(focus),
    [w, J] = Z(!1),
    [brand, setBrand] = Z(""),
    sending=Ki(false),
    e = a.role === "planner" || a.role === "dyehouse";
  if (!v) return loadError?i(PlanRequestError,{message:loadError,retry:c}):i(T,{});

  let k = v.lots,
    $ = [...new Set(k.map((O) => O.mc))],
    brandsOf = (O) => (O.orderDetails || []).map((order) => order.brand || "Not available"),
    brands = [...new Set(k.flatMap(brandsOf))].sort(),
    z = { Done: 0, "Part done": 0, "Not done": 0 };
  for (let O of k)
    if (O.entry && z[O.entry.status] !== void 0) z[O.entry.status]++;
  let y = k.filter((O) => O.entry && O.entry.status).length,
    pending = v.pendingSendCount ?? k.filter(O=>O.entry?.status&&!O.sent).length,
    A = m.trim().toUpperCase(),
    Y = k.filter(
      (O) =>
        (d === "ALL" || !$.includes(d) || O.mc === d) &&
        (l === "all" ||
          (l === "open" && !(O.entry && O.entry.status)) ||
          (l === "lab" && O.labdip === "NEEDED")) &&
        (!brand || brandsOf(O).includes(brand)) &&
        (!A ||
          [O.ref, O.ids, O.colour, O.cust, O.fabric, O.openLots,O.entry?.lots,...(O.jobCards||[]),
            ...(O.orderDetails||[]).flatMap(order=>[order.oid,order.brand,order.gsm,order.uom,order.refPo])]
            .join(" ")
            .toUpperCase()
            .includes(A)),
    ),
    W = ii() > v.graceEnd && v.tracker.open > 0 && k.some(lot=>!lot.excelHistory&&!lot.entry?.status),
    G = async () => {
      if(sending.current || !pending)return;
      sending.current=true;
      J(true);
      try{
        const result=await L("/api/closing/send",{day:p});
        if(!result.ok){r(result.error,"err");return;}
        r(result.unchanged?"No new closings to send.":result.replanError?"Closings sent. Review the next plan.":"Closings sent to Planning.",result.replanError?"warn":"ok");
        await c();
      }finally{J(false);sending.current=false;}
    };
  return i(
    "div",
    {
      children: [
        loadError&&i(PlanRequestError,{message:loadError,retry:c}),
        (a.role==="planner"||a.role==="dyehouse")&&i(DepartmentFileBack,{kind:"closing",day:p,reload:c}),
        i(
          "div",
          {
            class: "card pad mb12",
            children: [
              i(
                "div",
                {
                  class: "row wrap gap16 stack-phone",
                  children: [
                    i(
                      "div",
                      {
                        class: "grow",
                        children: [
                          i(
                            "div",
                            {
                              class: "small muted",
                              children: [
                                "Issued plan ",
                                v.issuedAt
                                  ? `- ${gi(v.issuedAt)}${v.issuedBy?` by ${v.issuedBy}`:""}`
                                  : "",
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                          i(
                            "h2",
                            {
                              class: "daytitle",
                              style: { fontSize: "22px" },
                              children: I(p, "dddd dd-mmm-yyyy"),
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              class: "row wrap gap12 mt8 small",
                              children: [
                                i(
                                  "span",
                                  {
                                    children: [
                                      i(
                                        "b",
                                        { children: y },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      "/",
                                      k.length,
                                      " lots entered",
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "span",
                                  {
                                    class: "row gap4",
                                    children: [
                                      i(
                                        "span",
                                        {
                                          class: "badge good",
                                          children: ["Done ", z.Done],
                                        },
                                        void 0,
                                        !0,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "span",
                                        {
                                          class: "badge warn",
                                          children: ["Part ", z["Part done"]],
                                        },
                                        void 0,
                                        !0,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "span",
                                        {
                                          class: "badge crit",
                                          children: [
                                            "Not done ",
                                            z["Not done"],
                                          ],
                                        },
                                        void 0,
                                        !0,
                                        void 0,
                                        this,
                                      ),
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              class: "mt8",
                              style: { maxWidth: "460px" },
                              children: i(
                                ki,
                                {
                                  v: k.length ? y / k.length : 0,
                                  kind: y === k.length ? "good" : "",
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      {
                        class: "col",
                        style: { alignItems: "flex-end" },
                        children: [
                          e &&
                            i(
                              U,
                              {
                                kind: "primary big",
                                icon: "upload",
                                onClick: G,
                                disabled: w || pending === 0,
                                children: w
                                  ? "Sending..."
                                  : pending ? `Send to planning (${pending})` : k.some(O=>O.sent) ? "All saved closings sent" : "Nothing to send yet",
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          v.sends[0] &&
                            i(
                              "div",
                              {
                                class: "small muted",
                                children: [
                                  "Last sent ",
                                  hi(v.sends[0].at),
                                  " by ",
                                  v.sends[0].by,
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "mt12 col gap8",
                  children: [
                    W &&
                      i(
                        V,
                        {
                          kind: "crit",
                          children: [
                            "The grace day (",
                            I(v.graceEnd, "ddd dd-mmm"),
                            ") is over and ",
                            v.tracker.open,
                            v.strictOpenReservation ? " tracker rows remain reserved. Other eligible lots can proceed." : " tracker rows are still open - they are back in the plan as NOT UPDATED. Enter and send the closings.",
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                    v.sends[0] &&
                      i(
                        "div",
                        {
                          class: "small ink2",
                          children: [
                            "Tracker now: ",
                            v.tracker.closed,
                            " closed, ",
                            v.tracker.part,
                            " part closed, ",
                            v.tracker.notDone,
                            " not done, ",
                            v.tracker.open,
                            " open.",
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "toolbar",
            children: [
              i(
                pi,
                {
                  value: t,
                  onChange: g,
                  options: [
                    ["lots", "Lots"],
                    ["machine", "Machine plan"],
                  ],
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              t === "lots" &&
                i(
                  pi,
                  {
                    value: l,
                    onChange: f,
                    options: [
                      ["all", "All"],
                      ["open", "Not entered"],
                      ["lab", "Lab dip"],
                    ],
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              t === "lots" &&
                i(
                  "input",
                  {
                    class: "input",
                    style: { width: "200px" },
                    placeholder: "Find lot, Job Card, order",
                    "aria-label": "Find lot, Job Card, order, colour or brand",
                    value: m,
                    onInput: (O) => b(O.target.value),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              i("div", { class: "grow hide-phone" }, void 0, !1, void 0, this),
              t === "lots" && brands.length > 1 &&
                i("select", { class: "input", "aria-label": "Brand", value: brand, onChange: (O) => setBrand(O.target.value),
                  children: [i("option", { value: "", children: "All brands" }, ""), ...brands.map((O) => i("option", { value: O, children: O }, O))] }),
              i(
                "span",
                {
                  class: "hide-phone row gap8",
                  children: [
                    i(
                      x,
                      {
                        href: `/api/export/day/${p}/pack.xlsx`,
                        children: "Day pack",
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      x,
                      {
                        href: `/api/export/day/${p}/closing.xlsx`,
                        children: "Closing sheet",
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        t === "lots" &&
          i(
            "div",
            {
              class: "chips mb12",
              children: ["ALL", ...$].map((O) =>
                i(
                  "button",
                  {
                    type: "button",
                    class: `chip ${d === O ? "on" : ""}`,
                    onClick: () => {
                      h(O), $i.set("closing.mc", O);
                    },
                    children: [
                      O === "ALL" ? "All machines" : O,
                      O !== "ALL" &&
                        i(
                          "span",
                          {
                            class: "d",
                            children: [
                              k.filter(
                                (Q) => Q.mc === O && Q.entry && Q.entry.status,
                              ).length,
                              "/",
                              k.filter((Q) => Q.mc === O).length,
                            ],
                          },
                          void 0,
                          !0,
                          void 0,
                          this,
                        ),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
              ),
            },
            void 0,
            !1,
            void 0,
            this,
          ),
        t === "machine"
          ? v.machine
            ? i(sp, { md: v.machine }, void 0, !1, void 0, this)
            : i(
                S,
                {
                  title: "No machine view for this day",
                  children:
                    "It was issued in the Excel planner - use the lot list.",
                },
                void 0,
                !1,
                void 0,
                this,
              )
          : A ? i(ProductionResults,{scope:"closing",query:m,status:l,mc:$.includes(d)?d:"ALL",brand,
              renderLot:(hit,refresh)=>i(MatchedLot,{hit,scope:"closing",user:a,refresh})})
          : i(
              X,
              {
                children: [
                  Y.length === 0 &&
                    i(S, { title: "No lots here" }, void 0, !1, void 0, this),
                  i(
                    "div",
                    {
                      class: "lots-grid closing-batches",
                      children: Y.map((O) =>
                        i(
                          ClosingBatch,
                          {lot:O,day:p,canEdit:e,canHold:v.canHold,reasons:o,refresh:c,machines:v.machineNames||[],request:L,notify:r,
                            formatDate:day=>I(day,"iso"),today:I(ii(),"iso")},
                          O.ref,
                          !1,
                          void 0,
                          this,
                        ),
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
        i(
          "div",
          {
            class: "only-phone row wrap gap8 mt16",
            children: [
              i(
                x,
                {
                  href: `/api/export/day/${p}/pack.xlsx`,
                  children: "Day pack",
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                x,
                {
                  href: `/api/export/day/${p}/closing.xlsx`,
                  children: "Closing sheet",
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),

      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function or({ ids: p, onClose: a, onDone: o }) {
  let r = u(),
    [n, v] = Z(""),
    [c, d] = Z(!1),
    [h, l] = Z(""),
    [f, t] = Z(!1);
  return i(
    Xi,
    {
      title: "Pre-plan",
      onClose: a,
      footer: i(
        X,
        {
          children: [
            i(U, { onClick: a, children: "Cancel" }, void 0, !1, void 0, this),
            i(
              U,
              {
                kind: "primary",
                onClick: async () => {
                  t(!0);
                  let m = await L("/api/preplan/add", {
                    ids: p,
                    day: li(n),
                    first: c,
                    note: h,
                  });
                  if ((t(!1), m.ok))
                    r(
                      `${m.n} order line(s) pre-planned - the plan was refreshed.`,
                      "ok",
                    ),
                      C(),
                      o && o(),
                      a();
                  else r(m.error, "err");
                },
                disabled: f,
                children: f ? "Saving..." : "Pre-plan",
              },
              void 0,
              !1,
              void 0,
              this,
            ),
          ],
        },
        void 0,
        !0,
        void 0,
        this,
      ),
      children: i(
        "div",
        {
          class: "col gap12",
          children: [
            i(
              "div",
              {
                class: "ink2",
                children: [
                  p.length,
                  " order line",
                  p.length > 1 ? "s" : "",
                  ": ",
                  i(
                    "span",
                    {
                      class: "small",
                      children: [
                        p.slice(0, 12).join(", "),
                        p.length > 12 ? ` ... (+${p.length - 12})` : "",
                      ],
                    },
                    void 0,
                    !0,
                    void 0,
                    this,
                  ),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
            i(
              N,
              {
                label: "Dye on",
                hint: "Their own lot(s) on that day, booked before the auto plan.",
                children: i(
                  "input",
                  {
                    class: "input",
                    type: "date",
                    value: n,
                    onInput: (m) => v(m.target.value),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            i(
              "label",
              {
                class: "check",
                children: [
                  i(
                    "input",
                    {
                      type: "checkbox",
                      checked: c,
                      onChange: (m) => d(m.target.checked),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                  "First - planned before all other orders",
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
            i(
              N,
              {
                label: "Note (optional)",
                children: i(
                  "input",
                  {
                    class: "input",
                    value: h,
                    onInput: (m) => l(m.target.value),
                    placeholder: "e.g. buyer visit",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            i(
              V,
              {
                kind: "info",
                children:
                  "Fill this in with the merchandiser. The result is shown on the Pre-plan page.",
              },
              void 0,
              !1,
              void 0,
              this,
            ),
          ],
        },
        void 0,
        !0,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
// Shared explicit request failure state; never present an API error as empty orders.
// The last refresh failed while older data is still on screen.
function StaleRead({ message, retry }) {
  return i("div", { class: "mb12", role: "alert", children: i(V, { kind: "warn", children: [
    "These details may be out of date. ", message, " ",
    i(U, { size: "sm", onClick: retry, children: "Refresh" })
  ] }) });
}
function PlanRequestError({ message, retry }) {
  return i("div", { class: "empty nath-request-error", role: "alert", children: [
    i(V, { kind: "warn", children: message }),
    i(U, { onClick: retry, children: "Retry" })
  ] });
}
// Advanced Orders workbench. The server owns filtering, summary and selection validation.
function BulkOrderDialog({action, ids: originalIds, revision, close, done}) {
  const [excluded,setExcluded]=Z([]);
  const ids=originalIds.filter(id=>!excluded.includes(id));
  const remove=id=>setExcluded(old=>[...old,id]);
  const toast=u(), [reason,setReason]=Z(''), [note,setNote]=Z(''), [day,setDay]=Z(''), [first,setFirst]=Z(true), [type,setType]=Z('INT'), [entries,setEntries]=Z({}), [busy,setBusy]=Z(false), [error,setError]=Z('');
  const details=B(['redye','preplan'].includes(action)?'/api/plan/lines?'+new URLSearchParams([['limit','500'],['all','1'],['actionDetails',action],...originalIds.map(id=>['oid',id])]):null,[action,revision],{live:false});
  const selected=(details.data?.rows||[]).filter(x=>ids.includes(String(x.oid)));
  const redye=action==='redye';
  const [swatchType,setSwatchType]=Z('CUSTOMER'), [standard,setStandard]=Z('');
  const title={swatch:'Swatch instructions',hold:'Hold selected orders',release:'Release selected orders',preplan:'Pre-plan selected orders',redye:'Re-dye / rejection'}[action];
  const update=(id,key,val)=>setEntries(old=>({...old,[id]:{...old[id],[key]:val}}));
  const refs=x=>(x.redyeOptions||[]).filter(o=>!o.blocked).map(o=>o.lot);
  const blockedRefs=x=>(x.redyeOptions||[]).filter(o=>o.blocked);
  const chosenLot=x=>entries[x.oid]?.lot ?? (refs(x).length===1?refs(x)[0]:'');
  const maxFor=(x)=>x.redyeOptions?.find(o=>o.lot===chosenLot(x))?.maxKg;
  const input=(label,value,set,props={})=>i(N,{label,children:i('input',{class:'input',value,onInput:e=>set(e.target.value),...props})});
  const preplanBad=action==='preplan'?selected.filter(x=>x.hold||!(Number(x.pendQty)>0)||['In issued plan','In carried lot'].includes(x.status)):[];
  const preplanInvalid=action==='preplan'&&(details.loading||details.error||details.data?.revision!==revision||selected.length!==ids.length||preplanBad.length>0);
  const invalid=!ids.length||(action==='swatch'&&swatchType==='LAST'&&!standard.trim())||preplanInvalid||redye&&(details.loading||details.error||details.data?.revision!==revision||selected.length!==ids.length||selected.some(x=>!refs(x).includes(chosenLot(x))||!Number.isFinite(Number(entries[x.oid]?.kg))||!(Number(entries[x.oid]?.kg)>0)||(maxFor(x)!=null&&Number(entries[x.oid]?.kg)>maxFor(x))));
  const save=async()=>{
    if(busy||invalid)return;
    setBusy(true);setError('');
    const result=await L('/api/plan/orders/bulk',{action,ids,revision,reason,note,swatchType,lot:standard,day:action==='preplan'&&!first?li(day):0,first:action==='preplan'&&first,release:action==='hold'?li(day):0,type,entries:selected.map(x=>({oid:String(x.oid),lot:chosenLot(x),kg:entries[x.oid]?.kg}))});
    setBusy(false);
    if(!result.ok){setError(result.error||'Action failed.');return;}
    toast(action==='hold'||action==='release'?orderHoldMessage(result,action):result.unchanged?'Existing fixed or FIRST priorities retained.':`${result.n} records updated. ${result.replanned?'Plan refreshed.':result.error?'Re-plan pending: '+result.error:'Re-plan pending.'}`,result.skipped?.length||(!result.replanned&&!result.unchanged)?'warn':'ok');
    done();C();close();
  };
  return i(Xi,{title,wide:true,onClose:busy?null:close,footer:i(X,{children:[i(U,{disabled:busy,onClick:close,children:'Cancel'}),i(U,{kind:'primary',disabled:!!(busy||invalid||((action==='hold'||redye)&&!reason.trim())||(action==='preplan'&&!first&&!day)),onClick:save,children:busy?'Saving…':'Confirm '+ids.length+' orders'})]}),children:i('div',{class:'col gap12',children:[
    i('div',{class:'small',children:[i('b',{children:ids.length+' selected Order IDs'}),i('div',{class:'order-id-preview',children:ids.join(', ')}),excluded.length>0&&i('div',{class:'small muted',children:[excluded.length+' excluded from this action. ',i(U,{size:'sm',onClick:()=>setExcluded([]),children:'Restore selection'})]})]}),
    action==='swatch'&&i(N,{label:'Shade standard for unissued work',children:i('select',{class:'input',value:swatchType,onChange:e=>setSwatchType(e.target.value),
      children:[['CUSTOMER','Customer swatch'],['OWN','Own swatch'],['LAST','Last supply'],['','Clear manual instruction']].map(([value,label])=>i('option',{value,children:label},label))})}),
    action==='swatch'&&swatchType==='LAST'&&input('Last supply lot',standard,setStandard,{maxLength:160}),
    action==='hold'&&input('Hold reason',reason,setReason,{placeholder:'Reason for holding'}),
    action==='hold'&&input('Review date (optional)',day,setDay,{type:'date'}),
    action==='release'&&i('p',{class:'small muted',children:'Release these order-specific holds. Issued production and order-wide holds are not removed.'}),
    action==='preplan'&&(details.loading?i(T,{}):details.error?i(V,{kind:'warn',children:details.error}):preplanBad.length>0?i('div',{class:'col gap4',children:[i(V,{kind:'warn',children:'Ineligible: '+preplanBad.map(x=>x.oid+' — '+(x.hold?'held':x.status==='In issued plan'?'already issued':x.status==='In carried lot'?'carried':'no fresh pending quantity')).join('; ')}),i(U,{onClick:()=>setExcluded(old=>[...new Set([...old,...preplanBad.map(x=>String(x.oid))])]),children:'Exclude ineligible orders'})]}):selected.length!==ids.length?i(V,{kind:'warn',children:'Selection changed. Close and select current orders again.'}):null),
    action==='preplan'&&i(N,{label:'Priority',children:i('select',{class:'input',value:first?'first':'date',onChange:e=>setFirst(e.target.value==='first'),children:[i('option',{value:'first',children:'FIRST · earliest slot'}),i('option',{value:'date',children:'Requested dyeing date'})]})}),
    action==='preplan'&&!first&&input('Dyeing date',day,setDay,{type:'date'}),
    redye&&i(N,{label:'Type',children:i('select',{class:'input',value:type,onChange:e=>setType(e.target.value),children:[i('option',{value:'INT',children:'Internal re-dye'}),i('option',{value:'CUST',children:'Customer rejection'})]})}),
    redye&&input('Reason',reason,setReason),
    redye&&selected.some(row=>!refs(row).length)&&i('details',{class:'small muted',children:[i('summary',{children:'Find a missing original lot'}),i('p',{children:'Check Dye-house Closing or the closed lots in Pendency. Reconcile shared physical lots before requesting re-dye.'})]}),
    redye&&(details.error?i(V,{kind:'warn',children:details.error}):details.loading?i(T,{}):i('div',{class:'order-bulk-rows',children:selected.map(x=>i('div',{class:'order-bulk-row',children:[i('div',{children:[i('b',{children:x.oid}),i('div',{class:'small muted',children:x.fabric+' · '+x.colour}),...blockedRefs(x).map(o=>i(V,{kind:'warn',children:o.lot+' — '+o.reason})),i(U,{size:'sm',onClick:()=>remove(String(x.oid)),children:!refs(x).length?'Exclude — unavailable lot':'Exclude this order'})]}),i(N,{label:'Original lot',children:i('select',{class:'input',value:chosenLot(x),onChange:e=>update(x.oid,'lot',e.target.value),children:[i('option',{value:'',children:refs(x).length?'Select closed lot':blockedRefs(x).length?'Already requested — see active request above':'No verified closed lot'}),...(x.redyeOptions||[]).map(o=>i('option',{value:o.lot,disabled:!!o.blocked,children:o.lot+' · '+(o.blocked?'Active request #'+o.activeRequest.id:o.source)+(o.maxKg!=null?' · max '+o.maxKg+' KG':' · verify actual KG')}))]})}),i('div',{class:'col gap4',children:[input('Rejected KG',entries[x.oid]?.kg||'',v=>update(x.oid,'kg',v),{type:'number',disabled:!refs(x).length,min:'0.001',max:maxFor(x)??undefined,step:'any'}),maxFor(x)>0&&i(U,{size:'sm',onClick:()=>update(x.oid,'kg',String(maxFor(x))),children:'Use full '+maxFor(x)+' KG (if all rejected)'})]})]},String(x.oid)))})),
    action!=='release'&&input('Note (optional)',note,setNote),error&&i(V,{kind:'warn',children:error})
  ]})});
}
function nr({user:p,route:a}) {
  const toast=u(), [url,update]=useWorkspaceQuery();
  const keys=['q','customer','brand','fabric','colour','status','risk','all','pending','order','oid','lot','sort','dir'];
  const filters=Object.fromEntries(keys.map(key=>[key,url.get(key)||(key==='customer'?url.get('cust'):null)||'']));
  const page=Math.max(0,Math.trunc(Number(url.get('page'))||1)-1);
  const size=[50,100,250].includes(Number(url.get('limit'))) ? Number(url.get('limit')) : 100;
  const setPage=index=>update({page:index ? index+1 : null});
  const setSize=limit=>update({limit,page:null});
  const [selection,setSelection]=Z(new Set()),[selectedRevision,setSelectedRevision]=Z(''),[detail,setDetail]=Z(null),[action,setAction]=Z(''),[selecting,setSelecting]=Z(false);
  const advanced=['brand','fabric','colour','order','lot','risk','sort'].some(key=>filters[key]);
  const serialized=new URLSearchParams(filters).toString(), search=Qi(serialized,300);
  const params=new URLSearchParams(search);params.set('limit',String(size));params.set('offset',String(page*size));
  const requestKey='/api/plan/lines?'+params;
  const request=B(requestKey,[search,page,size]);
  const facets=B('/api/plan/facets');
  const K=request.data, Q=facets.data||{}, planner=p.role==='planner', merch=p.role==='merch', editable=planner||merch;
  const waiting=request.loading||search!==serialized||request.requestKey!==requestKey;
  const currentSelectionContext=Ki(''); currentSelectionContext.current=p.owners+'|'+serialized+'|'+(K?.revision||'');
  const ready=!!(K&&!waiting&&!request.error&&(merch||!K.draftOnly)&&!K.stale);
  const activeSelection=ready&&K.revision===selectedRevision?selection:new Set();
  s(()=>{setSelection(new Set());setSelectedRevision('');},[serialized,p.owners]);
  const rows=Array.isArray(K?.rows)?K.rows:[], selectable=rows.filter(x=>x.selectable), total=K?.total||0;
  const bulkLimit=K?.bulkLimit||500;
  const resetSelection=()=>{setSelection(new Set());setSelectedRevision('');};
  const change=(key,value)=>{resetSelection();update({[key]:value,page:null,...(key==='customer'?{cust:null}:{})});};
  const clear=()=>{resetSelection();update({...Object.fromEntries(keys.map(key=>[key,null])),cust:null,page:null});};
  const choose=values=>{if(!ready)return;if(values.size>bulkLimit){toast('Select up to '+bulkLimit+' orders per bulk operation.','warn');return;}setSelection(values);setSelectedRevision(K.revision);};
  const allMatches=async()=>{const context=currentSelectionContext.current;setSelecting(true);const q=new URLSearchParams(search);q.set('selection','1');const result=await L(scopedPath('/api/plan/lines?'+q,p.owners));setSelecting(false);if(context!==currentSelectionContext.current)return;if(result.ok&&!result.draftOnly&&!result.stale&&result.revision===K.revision)choose(new Set(result.ids));else toast(result.error||'Plan changed. Refresh the search.','err');};
  const datalist=(key,label,options)=>i(N,{label,children:i(X,{children:[i('input',{class:'input',value:filters[key],list:'order-filter-'+key,placeholder:'All '+label.toLowerCase(),onInput:e=>change(key,e.target.value)}),i('datalist',{id:'order-filter-'+key,children:(options||[]).map(v=>i('option',{value:v},v))})]})});
  const dropdown=(key,label,options)=>i(N,{label,children:i('select',{class:'input',value:filters[key],onChange:e=>change(key,e.target.value),children:[i('option',{value:'',children:'All'}),...(options||[]).map(v=>i('option',{value:v,children:v},v))]})});
  const cols=[['Customer',x=>x.cust],['Order No.',x=>x.order],['Order ID',x=>x.jw ? i('a',{href:'#/jobwork?q='+encodeURIComponent(x.oid),onClick:e=>e.stopPropagation(),children:x.oid}) : i('a',{href:'/orders/detail/'+encodeURIComponent(x.oid),onClick:e=>e.stopPropagation(),children:x.oid})],['Source',x=>x.jw?'Jobwork':x.existingOnly?'Existing Job Card':x.carryQty>0?'Pendency and carry-forward':'ERP Pendency'],['Job Cards',x=>x.jcNos],['Existing KG',x=>P(x.openKg,2)],['Fresh requirement',x=>P(x.newQty,2)],['Planned KG',x=>P(x.planKg,2)],['Brand',x=>x.brand],['Fabric / Article',x=>[x.fabric,x.article&&x.article!==x.fabric?x.article:''].filter(Boolean).join(' / ')],['Colour',x=>x.colour],['UOM',x=>x.uom],['Qty to dye',x=>P(x.pendQty||0,2)],['Pending KG',x=>R(x.pendKg||0)],['Delivery',x=>I(x.del,'dd-mmm-yy')],['Group',x=>x.grp],['Fabric req. by',x=>I(x.req,'dd-mmm-yy')],['Dye by',x=>I(x.dyeDeadline,'dd-mmm-yy')],['Dye from',x=>I(x.start,'dd-mmm-yy')],['Dye to',x=>I(x.end,'dd-mmm-yy')],['Lot refs',x=>x.ref],['Open lots',x=>x.openLots],['Status',x=>i('div',{class:'row wrap gap4',children:[i(M,{children:x.status}),x.waitDetail&&i('details',{children:[i('summary',{children:'Machine limits'}),x.waitDetail]}),x.stockStatus?.includes('shortage')&&i(M,{kind:'warn',children:x.stockStatus}),x.prePlan&&i(M,{kind:'info',children:x.prePlan})]})],['Dye deadline check',x=>i(Ti,{r:x.risk})],['Merchandisers',x=>x.merch]];
  const checked=selectable.length>0&&selectable.every(x=>activeSelection.has(String(x.oid)));
  const pages=Math.max(1,Math.ceil(total/size));
  s(()=>{if(!waiting&&page>=pages)setPage(pages-1);},[waiting,page,pages]);
  const summary=K?.summary||{};
  return i('div',{class:'orders-workbench col gap12',children:[
    i('section',{class:'card order-search-card',children:[i('div',{class:'row wrap gap8',children:[i('h3',{children:'Find dyeing requirements'}),i('div',{class:'grow'}),i(U,{onClick:clear,children:'Clear filters'}),waiting?i(U,{disabled:true,children:'Export Excel'}):i(x,{href:'/api/export/lines.xlsx?'+search,children:'Export Excel'})]}),i('div',{class:'order-filters',children:[
      i(N,{label:'Search',children:i('input',{class:'input',value:filters.q,placeholder:'Order, fabric or colour',onInput:e=>change('q',e.target.value)})}),
      i(N,{label:'Order IDs',children:i('input',{class:'input',value:filters.oid,placeholder:'One or more Order IDs',onInput:e=>change('oid',e.target.value)})}),
      datalist('customer','Customer',Q.custs),dropdown('status','Planning status',Q.statuses)
    ]}),i(ExpandableDetails,{className:'order-advanced',expand:advanced,children:[
      i('summary',{children:'More filters'}),
      i('div',{class:'order-filters',children:[
        datalist('brand','Brand',Q.brands),datalist('fabric','Fabric / Article',Q.fabrics),datalist('colour','Colour',Q.colours),
        ...[['order','Order number'],['lot','Manual lot or lot reference']].map(([key,label])=>i(N,{label,children:i('input',{class:'input',value:filters[key],onInput:e=>change(key,e.target.value)})},key)),
        dropdown('risk','Dye deadline check',Q.risks),
        i(N,{label:'Sort by',children:i('select',{class:'input',value:filters.sort,onChange:e=>change('sort',e.target.value),children:[['','Plan sequence'],['cust','Customer'],['order','Order number'],['oid','Order ID'],['fabric','Fabric'],['colour','Colour'],['pendKg','Pending KG'],['req','Requirement date'],['del','Delivery date'],['status','Status']].map(([value,label])=>i('option',{value,children:label},value))})}),
        i(N,{label:'Sort direction',children:i('select',{class:'input',value:filters.dir||'asc',onChange:e=>change('dir',e.target.value),disabled:!filters.sort,children:[i('option',{value:'asc',children:'Ascending'}),i('option',{value:'desc',children:'Descending'})]})})
      ]})
    ]}),filters.pending==='1'&&i('div',{class:'small muted',children:'Pending to dye · includes held, carried and issued lines'}),filters.all==='1'&&i('div',{class:'small muted',children:'All ERP lines — bulk actions apply only to eligible dyeing orders.'}),facets.error&&i(V,{kind:'warn',children:facets.error})]}),
    K&&!waiting&&i('div',{class:'order-summary',children:[['Order lines',total],['Planned',summary.planned||0],['Pending KG',R(K.kg||0)],['Dye deadline passed',summary.overdue||0],['Dyed late (recorded)',summary.dyedLate||0],['With open lots',summary.openLots||0]].map(([label,value])=>i('div',{class:'card order-stat',children:[i('span',{class:'muted small',title:label==='Dyed late (recorded)'?'Orders with an actual recorded dyeing date after the required date. Unknown actual dates are not counted.':undefined,children:label}),i('strong',{children:value})]},label))}),
    K?.draftOnly&&i(V,{kind:'info',children:merch?'Draft plan. Requests are checked against current ERP demand before approval.':'Draft from saved planning data. Bulk changes require a current machine plan.'}),
    K?.stale&&i(V,{kind:'warn',children:'Saved plan is stale. Search is read-only until Generate / Re-plan succeeds.'}),
    K?.missing?.length>0&&i(V,{kind:'warn',children:'IDs not found in these filters: '+K.missing.join(', ')}),
    editable&&i('div',{class:'card order-actions row wrap gap8',children:[i('b',{children:activeSelection.size+' selected'}),i(U,{size:'sm',disabled:!ready||selecting||!K?.selectable||K.selectable>bulkLimit,onClick:allMatches,title:K?.selectable>bulkLimit?'Narrow filters to '+bulkLimit+' or fewer, or select pages manually.':'Select all eligible matching Order IDs',children:selecting?'Selecting…':'Select matching ('+(K?.selectable||0)+')'}),i(U,{size:'sm',disabled:!activeSelection.size||selecting,onClick:resetSelection,children:'Clear selection'}),i('div',{class:'grow'}),...(planner?[['hold','Hold'],['release','Release'],['preplan','Pre-plan'],['swatch','Swatch'],['redye','Re-dye / Rejection']]:[['priorityRequest','Pre-plan'],['shadeRequest','Swatch'],...(K?.draftOnly?[]:[['request','Request hold']])]).map(([k,label])=>i(U,{size:'sm',disabled:!activeSelection.size||selecting,onClick:()=>setAction({kind:k,ids:[...activeSelection],revision:selectedRevision}),children:label},k))]}),
    i('div',{class:'card',children:request.error?i(PlanRequestError,{message:request.error,retry:request.reload}):waiting?i(T,{}):!rows.length?i(S,{title:'No order lines match',children:'Clear filters or generate a saved machine plan in Planning Data.'}):i(X,{children:[i('div',{class:'tablewrap max order-results',children:i('table',{class:'t',children:[i('thead',{children:i('tr',{children:[editable&&i('th',{class:'cb',children:i('input',{type:'checkbox','aria-label':'Select this page',disabled:!ready||!selectable.length,checked,onChange:()=>{const next=new Set(activeSelection);selectable.forEach(x=>checked?next.delete(String(x.oid)):next.add(String(x.oid)));choose(next);}})}),...cols.map(([label])=>i('th',{children:label},label))]})}),i('tbody',{children:rows.map((row,index)=>i('tr',{class:'click '+(activeSelection.has(String(row.oid))?'sel':''),onClick:e=>{if(!e.target.closest('input,button'))setDetail({...row,searchRevision:K.revision});},children:[editable&&i('td',{children:i('input',{type:'checkbox','aria-label':'Select '+row.oid,disabled:!ready||!row.selectable,checked:activeSelection.has(String(row.oid)),onChange:e=>{const next=new Set(activeSelection);e.target.checked?next.add(String(row.oid)):next.delete(String(row.oid));choose(next);}})}),...cols.map(([label,fn])=>i('td',{children:fn(row)},label))]},String(row.i??row.row??index)))})]})}),i('div',{class:'table-foot row wrap gap8',children:[i('span',{class:'small muted',children:`${page*size+1}–${Math.min((page+1)*size,total)} of ${total}`}),i('div',{class:'grow'}),i('select',{class:'input','aria-label':'Rows per page',value:size,onChange:e=>setSize(Number(e.target.value)),children:[50,100,250].map(n=>i('option',{value:n,children:n+' / page'},n))}),i(U,{size:'sm',disabled:page===0,onClick:()=>setPage(page-1),children:'Previous'}),i('span',{children:`${page+1} / ${pages}`}),i(U,{size:'sm',disabled:page+1>=pages,onClick:()=>setPage(page+1),children:'Next'})]})]})}),
    detail&&i(ep,{line:detail,user:ready&&detail.selectable&&detail.searchRevision===K.revision?p:{...p,role:'director'},onClose:()=>setDetail(null)}),action?.kind==='request'&&i(Hi,{ids:action.ids,request:true,onClose:()=>setAction(''),onDone:resetSelection}),merch&&action&&action.kind!=='request'&&i(RequestDialog,{ids:action.ids,initial:action.kind==='shadeRequest'?'SWATCH':'FIRST',close:()=>setAction(''),done:()=>{resetSelection();request.reload();}}),planner&&action&&action.kind!=='request'&&i(BulkOrderDialog,{action:action.kind,ids:action.ids,revision:action.revision,close:()=>setAction(''),done:()=>{resetSelection();request.reload();}})
  ]});
}
function vr({ user: p, route }) {
  const [params,update]=useWorkspaceQuery();
  const a=params.get("q")||"", r=params.get("day")||"", v=params.get("shade")||"", d=Number(params.get("limit"))||500;
  const o=q=>update({q}), n=day=>update({day}), c=shade=>update({shade}), h=limit=>update({limit});
  let [l, f] = Z(new Set()),
    [t, g] = Z(null),
    [m, b] = Z(null),
    w = Qi(a, 300),
    J = B("/api/plan/meta"),
    e = new URLSearchParams({ q: w, day: r, shade: v, mc:params.get("mc")||"", limit: String(d) }),
    { data: rawLots, loading: $, error: lotsError, reload: reloadLots } = B("/api/plan/lots?" + e, [w, r, v, d]),
    k = rawLots && Array.isArray(rawLots.rows) ? { ...rawLots, kg: rawLots.kg ?? 0 } : null;
  s(() => f(new Set()), [w, r, v]);
  let z = p.role === "planner",
    y = p.role === "merch",
    A =
      J.data && J.data.plan
        ? J.data.plan.dates.slice(0, J.data.plan.maxDay)
        : [],
    Y = [
      {
        h: "Day",
        r: (W) =>
          W.day
            ? i(
                "span",
                { class: "nowrap", children: I(W.date, "ddd dd-mmm") },
                void 0,
                !1,
                void 0,
                this,
              )
            : i(
                "span",
                { class: "muted", children: "-" },
                void 0,
                !1,
                void 0,
                this,
              ),
      },
      {
        h: "Lot ref",
        r: (W) =>
          i(
            "span",
            { class: "bold nowrap", children: W.ref || "no machine" },
            void 0,
            !1,
            void 0,
            this,
          ),
      },
      { h: "M/C", r: (W) => W.mc },
      { h: "Batch", n: !0, r: (W) => W.batch || "" },
      { h: "Kg", n: !0, r: (W) => R(W.kg) },
      { h: "Load", n: !0, r: (W) => (W.day ? fi(W.util) : "") },
      {
        h: "Colour",
        r: (W) =>
          i(
            "div",
            {
              class: "row gap4",
              children: [
                i(ri, { name: W.shade, seq: W.seq }, void 0, !1, void 0, this),
                i(
                  "span",
                  {
                    class: "ellipsis",
                    style: { maxWidth: "170px" },
                    children: W.colour,
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
      },
      { h: "Fabric / article", cls: "wrap", r: (W) => W.fabric },
      {
        h: "Customer",
        cls: "wrap",
        r: (W) => W.cust + (W.custCount > 1 ? ` +${W.custCount - 1}` : ""),
      },
      { h: "Order IDs", cls: "ids", r: (W) => W.ids },
      { h: "Manual lot nos.", cls: "ids", r: (W) => W.openLots },
      {
        h: "Req. by",
        r: (W) =>
          i(
            "span",
            { class: "nowrap", children: I(W.req, "dd-mmm") },
            void 0,
            !1,
            void 0,
            this,
          ),
      },
      {
        h: "Lab dip",
        r: (W) =>
          W.labdip === "NEEDED"
            ? i(
                M,
                { kind: "info", children: "Needed" },
                void 0,
                !1,
                void 0,
                this,
              )
            : "",
      },
      {
        h: "Check",
        r: (W) =>
          W.check === "OK"
            ? ""
            : i("span", { title: W.wait?.alternative || W.lowReason || undefined, children: [i(
                M,
                {
                  kind: W.check === "Small lot" ? "warn" : "crit",
                  children: W.check,
                },
                void 0,
                !1,
                void 0,
                this,
              ), W.wait?.alternative && i("div", { class: "small muted", children: W.wait.alternative })] }),
      },
    ];
  return i(
    "div",
    {
      children: [
        i(
          "div",
          {
            class: "toolbar",
            children: [
              i(
                "input",
                {
                  class: "input",
                  style: { width: "240px" },
                  placeholder: "Search lot ref, ID, colour, lot no...",
                  value: a,
                  onInput: (W) => o(W.target.value),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "select",
                {
                  class: "input",
                  value: r,
                  onChange: (W) => n(W.target.value),
                  children: [
                    i(
                      "option",
                      { value: "", children: "All days" },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i("option",{value:"scheduled",children:"Scheduled"}),i("option",{value:"unassigned",children:"Unscheduled"}),
                    A.map((W, G) =>
                      i(
                        "option",
                        {
                          value: G + 1,
                          children: ["Day ", G + 1, " - ", I(W, "ddd dd-mmm")],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "select",
                {
                  class: "input",
                  value: v,
                  onChange: (W) => c(W.target.value),
                  children: [
                    i(
                      "option",
                      { value: "", children: "All shades" },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    ["WHITE", "LIGHT", "MEDIUM", "DARK", "BLACK"].map((W) =>
                      i(
                        "option",
                        { value: W, children: W },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i("div", { class: "grow" }, void 0, !1, void 0, this),
              k &&
                i(
                  "span",
                  {
                    class: "small ink2",
                    children: [
                      i(
                        "b",
                        { children: P(k.total) },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      " lots - ",
                      i("b", { children: R(k.kg) }, void 0, !1, void 0, this),
                      " kg ",
                      $ &&
                        i(
                          "span",
                          { class: "spinner" },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
              i(
                x,
                {
                  href:
                    "/api/export/lots.xlsx?" +
                    new URLSearchParams({ q: w, day: r, shade: v }),
                  children: "Excel",
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "card",
            children: lotsError || (!$ && !k)
              ? i(PlanRequestError, { message: lotsError || "Invalid lot response from the server.", retry: reloadLots })
              : !k
              ? i(T, {}, void 0, !1, void 0, this)
              : i(
                  X,
                  {
                    children: [
                      i(
                        j,
                        {
                          cols: Y,
                          rows: k.rows,
                          keyOf: (W) => W.k,
                          selected: z ? l : null,
                          onSelect: f,
                          onRow: (W) => W.ref && g(W.ref),
                          empty: i(
                            S,
                            { title: "No lots match" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      k.total > k.rows.length &&
                        i(
                          "div",
                          {
                            class: "table-foot",
                            children: [
                              i(
                                "span",
                                {
                                  class: "small muted",
                                  children: [
                                    "Showing ",
                                    k.rows.length,
                                    " of ",
                                    P(k.total),
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                              i(
                                U,
                                {
                                  size: "sm",
                                  onClick: () => h(d + 1000),
                                  children: "Show more",
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            ],
                          },
                          void 0,
                          !0,
                          void 0,
                          this,
                        ),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        l.size > 0 &&
          z &&
          i(
            "div",
            {
              class: "selbar",
              children: [
                i(
                  "span",
                  { children: [l.size, " lots selected"] },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
                i(
                  U,
                  {
                    size: "sm",
                    kind: "primary",
                    icon: "hold",
                    onClick: () =>
                      b([
                        ...new Set(
                          k.rows
                            .filter((W) => l.has(W.k))
                            .flatMap((W) => W.oids),
                        ),
                      ]),
                    children: "Hold their order lines",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
                i(
                  U,
                  {
                    size: "sm",
                    kind: "ghost",
                    onClick: () => f(new Set()),
                    children: "Clear",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
        t &&
          i(
            Bi,
            { lotRef: t, user: p, onClose: () => g(null) },
            void 0,
            !1,
            void 0,
            this,
          ),
        m &&
          i(
            Hi,
            { ids: m, onClose: () => b(null), onDone: () => f(new Set()) },
            void 0,
            !1,
            void 0,
            this,
          ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
var Jo = (p) => (p ? I(p, "iso") : "");
function dr({ user: p }) {
  let a = u(),
    o = vi(),
    { data: r, reload: n, error: readError } = B("/api/holds"),
    [v, c] = Z(p.role === "merch" ? "req" : "hold"),
    [d, h] = Z(null),
    [l, f] = Z(new Set()),
    t = p.role === "planner";
  if (!r) return i(T, { read: { error: readError, reload: n } }, void 0, !1, void 0, this);
  let g = r.rows.filter((z) => z.hold === "Y"),
    m = r.rows.filter((z) => z.hold !== "Y"),
    b = r.requests.filter((z) => z.status === "open"),
    w = async (z) => {
      let y = await L("/api/holds/release", { ids: z });
      if (y.ok) a(orderHoldMessage(y,"release"), "ok");
      else a(y.error, "err");
      f(new Set()), C();
    },
    J = async (z, y) => {
      let A = await L("/api/holdreq/decide", { id: z.id, approve: y });
      if (A.ok)
        a(y ? orderHoldMessage(A,"hold") : "Request rejected", "ok");
      else a(A.error, "err");
      C();
    },
    e = (z) => (z.oid ? z.oid : "SO " + z.so),
    k = [
      {
        h: "Order ID / order",
        r: (z) =>
          i(
            "span",
            {
              class: "bold num",
              children:
                (z.info?.lot ? i("span",{children:["Lot ",z.info.lot,i("div",{class:"small muted",children:z.info.orders})]}) : z.oid) ||
                i(
                  X,
                  {
                    children: [
                      "SO ",
                      z.so,
                      " ",
                      i(
                        "span",
                        { class: "muted small", children: "(all lines)" },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
            },
            void 0,
            !1,
            void 0,
            this,
          ),
      },
      { h: "Customer", cls: "wrap", r: (z) => (z.info ? z.info.cust : "") },
      { h: "Fabric", cls: "wrap", r: (z) => (z.info ? z.info.fabric : "") },
      { h: "Colour", r: (z) => (z.info ? z.info.colour : "") },
      { h: "Qty to dye", r: (z) => (z.info ? z.info.qty : "") },
      { h: "Reason", cls: "wrap", r: (z) => z.why },
      {
        h: "Held on",
        r: (z) =>
          i(
            "span",
            { class: "nowrap", children: I(z.since, "dd-mmm") },
            void 0,
            !1,
            void 0,
            this,
          ),
      },
      {
        h: "Review date",
        r: (z) =>
          i(
            "span",
            { class: "nowrap", children: I(z.release, "dd-mmm") },
            void 0,
            !1,
            void 0,
            this,
          ),
      },
      {
        h: "Status now",
        r: (z) =>
          z.info
            ? i(
                "span",
                { class: "small", children: z.info.status },
                void 0,
                !1,
                void 0,
                this,
              )
            : "",
      },
      {
        h: "By",
        r: (z) =>
          i(
            "span",
            { class: "small muted", children: z.by },
            void 0,
            !1,
            void 0,
            this,
          ),
      },
    ],
    $ = [
      {
        h: "Order ID / order",
        r: (z) =>
          i(
            "span",
            { class: "bold num", children: z.oid || "SO " + z.so },
            void 0,
            !1,
            void 0,
            this,
          ),
      },
      {
        h: "Priority",
        r: (z) =>
          z.pri
            ? i(
                M,
                { kind: "info", children: ["P", z.pri] },
                void 0,
                !0,
                void 0,
                this,
              )
            : "",
      },
      {
        h: "Own swatch",
        r: (z) =>
          z.own === "Y"
            ? i(M, { children: "Own lot" }, void 0, !1, void 0, this)
            : "",
      },
      { h: "Note", cls: "wrap", r: (z) => z.why },
      { h: "Customer", cls: "wrap", r: (z) => (z.info ? z.info.cust : "") },
      {
        h: "Status now",
        r: (z) =>
          z.info
            ? i(
                "span",
                { class: "small", children: z.info.status },
                void 0,
                !1,
                void 0,
                this,
              )
            : "",
      },
    ];
  return i(
    "div",
    {
      children: [
        i(
          "div",
          {
            class: "toolbar",
            children: [
              p.role !== "merch" &&
                i(
                  pi,
                  {
                    value: v,
                    onChange: c,
                    options: [
                      ["hold", `On hold (${g.length})`],
                      ["other", `Priority / own swatch (${m.length})`],
                      [
                        "req",
                        `Requests${b.length ? " (" + b.length + ")" : ""}`,
                      ],
                    ],
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              i("div", { class: "grow" }, void 0, !1, void 0, this),
              t &&
                i(
                  U,
                  {
                    kind: "primary",
                    icon: "plus",
                    onClick: () => h({ hold: !0, why: pp[0] }),
                    children: "Add",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              p.role !== "merch" &&
                i(
                  x,
                  { href: "/api/export/holds.xlsx", children: "Excel" },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        v === "hold" &&
          i(
            "div",
            {
              class: "card",
              children: i(
                j,
                {
                  cols: k,
                  rows: g,
                  keyOf: (z) => z.id,
                  selected: t ? l : null,
                  onSelect: f,
                  onRow: t ? (z) => h(z) : null,
                  empty: i(
                    S,
                    {
                      icon: "hold",
                      title: "Nothing on hold",
                      children:
                        "Select order lines on Orders or Lots and click Hold.",
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            },
            void 0,
            !1,
            void 0,
            this,
          ),
        v === "other" &&
          i(
            "div",
            {
              class: "card",
              children: i(
                j,
                {
                  cols: $,
                  rows: m,
                  keyOf: (z) => z.id,
                  onRow: t ? (z) => h(z) : null,
                  empty: i(
                    S,
                    {
                      title: "No rows",
                      children:
                        "Give an Order ID priority 1 (plan first) or an own lot here (Add).",
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            },
            void 0,
            !1,
            void 0,
            this,
          ),
        v === "req" &&
          i(
            "div",
            {
              class: "col gap12",
              children: [
                r.requests.length === 0 &&
                  i(
                    S,
                    {
                      icon: "hold",
                      title: "No hold requests",
                      children:
                        p.role === "merch"
                          ? "Select order lines on My orders and tap Ask planner to hold."
                          : "Merchandisers can ask for a hold from their orders.",
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                r.requests.map((z) => {
                  let y = z.info ? JSON.parse(z.info) : null;
                  return i(
                    "div",
                    {
                      class: "card pad row wrap gap16",
                      children: [
                        i(
                          "div",
                          {
                            class: "grow",
                            children: [
                              i(
                                "div",
                                {
                                  class: "row wrap gap8",
                                  children: [
                                    i(
                                      "b",
                                      {
                                        class: "num",
                                        children: z.oid || "SO " + z.so,
                                      },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    y &&
                                      i(
                                        "span",
                                        { children: [y.cust, " - ", y.colour] },
                                        void 0,
                                        !0,
                                        void 0,
                                        this,
                                      ),
                                    i(
                                      M,
                                      {
                                        kind:
                                          z.status === "open"
                                            ? "warn"
                                            : z.status === "approved"
                                              ? "good"
                                              : "",
                                        children: z.status,
                                      },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                              i(
                                "div",
                                {
                                  class: "small ink2 mt8",
                                  children: [
                                    z.why,
                                    z.note ? " - " + z.note : "",
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                              i(
                                "div",
                                {
                                  class: "tiny muted mt8",
                                  children: [
                                    "Asked by ",
                                    z.by,
                                    " ",
                                    hi(z.at),
                                    z.decided_by
                                      ? ` - ${z.status} by ${z.decided_by} ${hi(z.decided_at)}`
                                      : "",
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                            ],
                          },
                          void 0,
                          !0,
                          void 0,
                          this,
                        ),
                        t &&
                          z.status === "open" &&
                          i(
                            "div",
                            {
                              class: "row",
                              children: [
                                i(
                                  U,
                                  {
                                    onClick: () => J(z, !1),
                                    children: "Reject",
                                  },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                                i(
                                  U,
                                  {
                                    kind: "primary",
                                    onClick: () => J(z, !0),
                                    children: "Hold it",
                                  },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                      ],
                    },
                    void 0,
                    !0,
                    void 0,
                    this,
                  );
                }),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
        l.size > 0 &&
          i(
            "div",
            {
              class: "selbar",
              children: [
                i(
                  "span",
                  { children: [l.size, " selected"] },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
                i(
                  U,
                  {
                    size: "sm",
                    kind: "primary",
                    onClick: () => w(r.rows.filter((z) => l.has(z.id)).map(e)),
                    children: "Release",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
                i(
                  U,
                  {
                    size: "sm",
                    kind: "ghost",
                    onClick: () => f(new Set()),
                    children: "Clear",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
        d &&
          i(
            zo,
            {
              h: d,
              onClose: () => h(null),
              onSaved: () => {
                h(null), C();
              },
            },
            void 0,
            !1,
            void 0,
            this,
          ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function zo({ h: p, onClose: a, onSaved: o }) {
  let r = u(),
    n = vi(),
    [v, c] = Z({
      id: p.id,
      oid: p.oid || "",
      so: p.so || "",
      pri: p.pri ?? "",
      hold: p.hold === "Y" || p.hold === !0,
      own: p.own === "Y",
      why: p.why || "",
      release: Jo(p.release),
      since: p.since,
      note: p.note || "",
    }),
    d = (f, t) => c((g) => ({ ...g, [f]: t })),
    h = async () => {
      let f = await L("/api/holds/save", { ...v, release: li(v.release) });
      if (f.ok) r(f.replanned?"Hold saved. Plan refreshed.":("Hold saved. "+(f.planError||"")), f.planError?"warn":"ok"), o();
      else r(f.error, "err");
    },
    l = async () => {
      if (
        !(await n({
          title: "Delete this row?",
          text: "The line goes back to normal planning (default priority, no hold).",
          danger: !0,
          yes: "Delete",
        }))
      )
        return;
      const result=await L("/api/holds/delete", { id: p.id });
      if(result.ok)o();else r(result.error,"err");
    };
  return i(
    wi,
    {
      title: p.hold==="Y" && p.why==="Customer short closed / cancelled" ? "Customer closure · enter a note to reopen" : p.id ? "Hold list row" : "Add to the hold list",
      onClose: a,
      footer: i(
        X,
        {
          children: [
            p.id &&
              i(
                U,
                {
                  kind: "danger",
                  icon: "trash",
                  onClick: l,
                  children: "Delete",
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            i("div", { class: "grow" }, void 0, !1, void 0, this),
            i(U, { onClick: a, children: "Cancel" }, void 0, !1, void 0, this),
            i(
              U,
              { kind: "primary", onClick: h, children: "Save" },
              void 0,
              !1,
              void 0,
              this,
            ),
          ],
        },
        void 0,
        !0,
        void 0,
        this,
      ),
      children: i(
        "div",
        {
          class: "col gap12",
          children: [
            i(
              "div",
              {
                class: "grid g2",
                children: [
                  i(
                    N,
                    {
                      label: "Order ID",
                      hint: "One order line",
                      children: i(
                        "input",
                        {
                          class: "input",
                          value: v.oid,
                          onInput: (f) => d("oid", f.target.value),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                  i(
                    N,
                    {
                      label: "or Order No.",
                      hint: "Every line of the order",
                      children: i(
                        "input",
                        {
                          class: "input",
                          value: v.so,
                          onInput: (f) => d("so", f.target.value),
                          disabled: !!v.oid,
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
            i(
              "label",
              {
                class: "check",
                children: [
                  i(
                    "input",
                    {
                      type: "checkbox",
                      checked: v.hold,
                      onChange: (f) => d("hold", f.target.checked),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                  "On hold (kept out of the plan)",
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
            v.hold &&
              i(
                X,
                {
                  children: [
                    i(
                      N,
                      {
                        label: "Reason",
                        children: [
                          i(
                            "div",
                            {
                              class: "chips",
                              style: { flexWrap: "wrap" },
                              children: pp.map((f) =>
                                i(
                                  "button",
                                  {
                                    type: "button",
                                    class: `chip ${v.why === f ? "on" : ""}`,
                                    onClick: () => d("why", f),
                                    children: f,
                                  },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                              ),
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "input",
                            {
                              class: "input mt8",
                              value: v.why,
                              onInput: (f) => d("why", f.target.value),
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      N,
                      {
                        label: "Review date",
                        hint: "Release manually when ready",
                        children: i(
                          "input",
                          {
                            class: "input",
                            type: "date",
                            value: v.release,
                            onInput: (f) => d("release", f.target.value),
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            i(
              N,
              {
                label: "Priority (1 = plan first ... 4 = last)",
                hint: "Empty = default priority (Settings)",
                children: i(
                  "select",
                  {
                    class: "input",
                    value: v.pri,
                    onChange: (f) => d("pri", f.target.value),
                    children: [
                      i(
                        "option",
                        { value: "", children: "Default" },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      [1, 2, 3, 4].map((f) =>
                        i(
                          "option",
                          { value: f, children: f },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      ),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            i(
              "label",
              {
                class: "check",
                children: [
                  i(
                    "input",
                    {
                      type: "checkbox",
                      checked: v.own,
                      onChange: (f) => d("own", f.target.checked),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                  "Own swatch - always its own lot (not clubbed)",
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
            !v.hold &&
              i(
                N,
                {
                  label: "Note",
                  children: i(
                    "input",
                    {
                      class: "input",
                      value: v.why,
                      onInput: (f) => d("why", f.target.value),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
          ],
        },
        void 0,
        !0,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
var Jp = [
  { key: "closed", label: "Closed", color: "#0ca30c" },
  { key: "part", label: "Part closed", color: "#fab219" },
  { key: "notDone", label: "Not done", color: "#D70F16" },
  { key: "open", label: "Open", color: "#C7C7CC" },
];
function Yo() {
  let p = Ki(null),
    [a, o] = Z(600);
  return (
    s(() => {
      if (!p.current) return;
      let r = new ResizeObserver((n) =>
        o(Math.max(280, n[0].contentRect.width)),
      );
      return r.observe(p.current), () => r.disconnect();
    }, []),
    [p, a]
  );
}
function Zo(p) {
  if (p <= 0) return 1;
  let a = Math.pow(10, Math.floor(Math.log10(p)));
  for (let o of [1, 2, 2.5, 5, 10]) if (o * a >= p) return o * a;
  return 10 * a;
}
function Oo({ rows: p }) {
  let [a, o] = Yo(),
    r = 220,
    n = 40,
    v = 8,
    c = 22,
    d = 26,
    h = p.map((w) => Jp.reduce((J, e) => J + (w[e.key] || 0), 0)),
    l = Zo(Math.max(1, ...h)),
    f = (o - 40 - 8) / Math.max(1, p.length),
    t = Math.min(24, f * 0.6),
    g = (w) => 22 + 172 * (1 - w / l),
    m = [0, l / 2, l],
    b = (w, J) =>
      Di(
        w,
        Ei(
          [
            ...Jp.map((e) => [e.label, P(J[e.key] || 0) + " lines", e.color]),
            ["Closed kg", J.pct === null ? "-" : fi(J.pct)],
          ],
          I(J.date, "ddd dd-mmm-yy"),
        ),
      );
  return i(
    "div",
    {
      class: "chart",
      ref: a,
      children: [
        i(
          "div",
          {
            class: "legend",
            children: Jp.map((w) =>
              i(
                "span",
                {
                  children: [
                    i(
                      "i",
                      { style: { background: w.color } },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    w.label,
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            ),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "svg",
          {
            width: o,
            height: 220,
            role: "img",
            "aria-label": "Tracker lines per issued day by closing status",
            children: [
              m.map((w) =>
                i(
                  "g",
                  {
                    children: [
                      i(
                        "line",
                        {
                          x1: 40,
                          x2: o - 8,
                          y1: g(w),
                          y2: g(w),
                          stroke: "var(--hair)",
                          "stroke-width": "1",
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      i(
                        "text",
                        {
                          x: 34,
                          y: g(w) + 4,
                          "text-anchor": "end",
                          children: _p(w),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
              ),
              p.map((w, J) => {
                let e = 40 + f * J + f / 2,
                  k = 0,
                  $ = Jp.map((z) => ({ k: z, v: w[z.key] || 0 })).filter(
                    (z) => z.v > 0,
                  );
                return i(
                  "g",
                  {
                    onPointerMove: (z) => b(z, w),
                    onPointerLeave: ji,
                    style: { cursor: "default" },
                    children: [
                      i(
                        "rect",
                        {
                          x: e - f / 2,
                          y: 22,
                          width: f,
                          height: 172,
                          fill: "transparent",
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      $.map((z, y) => {
                        let A = g(k),
                          Y = g(k + z.v);
                        k += z.v;
                        let W = y === $.length - 1,
                          G = Math.max(0, A - Y - (y > 0 ? 2 : 0)),
                          K = e - t / 2,
                          O = Y,
                          Q = W ? Math.min(4, G, t / 2) : 0,
                          q = `M${K},${O + G} L${K},${O + Q} Q${K},${O} ${K + Q},${O} L${K + t - Q},${O} Q${K + t},${O} ${K + t},${O + Q} L${K + t},${O + G} Z`;
                        return i(
                          "path",
                          { d: q, fill: z.k.color },
                          void 0,
                          !1,
                          void 0,
                          this,
                        );
                      }),
                      w.pct !== null &&
                        i(
                          "text",
                          {
                            class: "lbl",
                            x: e,
                            y: g(h[J]) - 6,
                            "text-anchor": "middle",
                            children: fi(w.pct),
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      i(
                        "text",
                        {
                          x: e,
                          y: 212,
                          "text-anchor": "middle",
                          children: I(w.date, "dd-mmm"),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                );
              }),
              i(
                "line",
                {
                  x1: 40,
                  x2: o - 8,
                  y1: g(0),
                  y2: g(0),
                  stroke: "var(--muted)",
                  "stroke-width": "1",
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function lr({ rows: p, value: a, label: o, extra: r }) {
  let n = Math.max(1, ...p.map(a));
  return i(
    "div",
    {
      children: p.map((v) =>
        i(
          "div",
          {
            class: "hbar",
            onPointerMove: (c) => Di(c, Ei(r(v), o(v))),
            onPointerLeave: ji,
            children: [
              i(
                "div",
                { class: "ellipsis", title: o(v), children: o(v) },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  children: i(
                    "div",
                    { class: "bar", style: { width: (a(v) / n) * 100 + "%" } },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "div",
                { class: "right num ink2", children: [R(a(v)), " kg"] },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
function Dp({ title: p, sub: a, chart: o, table: r }) {
  let [n, v] = Z("chart");
  return i(
    "div",
    {
      class: "card",
      children: [
        i(
          "div",
          {
            class: "hd",
            children: [
              i(
                "div",
                {
                  class: "grow",
                  children: [
                    i("h3", { children: p }, void 0, !1, void 0, this),
                    a &&
                      i(
                        "div",
                        { class: "small muted", children: a },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                pi,
                {
                  value: n,
                  onChange: v,
                  options: [
                    ["chart", "Chart"],
                    ["table", "Table"],
                  ],
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          { class: "bd", children: n === "chart" ? o : r },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function hr({ user: p }) {
  let { data: a, error: readError, reload: readAgain } = B("/api/dashboard");
  if (!a) return i(T, { read: { error: readError, reload: readAgain } }, void 0, !1, void 0, this);
  let o = a.dash;
  if (!o)
    return i(
      S,
      { icon: "chart", title: "No plan yet" },
      void 0,
      !1,
      void 0,
      this,
    );
  let r = o.kpi;
  return i(
    "div",
    {
      class: "col gap16",
      children: [
        i(
          "div",
          {
            class: "grid g5",
            children: [
              i(
                Ci,
                {
                  hero: !0,
                  href: "#/orders?pending=1", label: "Pending to dye",
                  value: _p(r.pendKg) + " kg",
                  sub: `${P(r.pendLines)} order lines - ${P(r.sos)} orders`,
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                Ci,
                {
                  href: "#/lots?day=scheduled", label: "Lots planned",
                  value: P(r.nLots),
                  sub: r.capLots
                    ? `${r.daysOfWork.toFixed(1)} days at ${r.capLots} lots/day`
                    : `${r.maxDay} plan days`,
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                Ci,
                {
                  href: "#/machine", label: r.day1
                    ? "Plan " + I(r.day1.date, "ddd dd-mmm")
                    : "Next day",
                  value: r.day1 ? `${r.day1.lots} lots` : "-",
                  sub: r.day1
                    ? `${R(r.day1.kg)} kg - ${fi(r.day1.kgUtil)} of machine kg`
                    : "",
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                Ci,
                {
                  href: "#/closings", label: r.closed
                    ? "Closed " + I(r.closed.date, "ddd dd-mmm")
                    : "Closed",
                  value:
                    r.closed && r.closed.pct !== null ? fi(r.closed.pct) : "-",
                  sub: r.closed
                    ? `of plan kg - lots ${r.closed.lotsClosed}/${r.closed.lots}, lines ${r.closed.linesClosed}/${r.closed.lines}`
                    : "nothing issued yet",
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                Ci,
                {
                  href: "#/orders?pending=1&risk=OVERDUE", label: "Dye deadline passed",
                  value: P(r.overLines),
                  sub: `lines - ${R(r.overKg)} kg - ${P(r.lateLines)} will be late`,
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "grid g2",
            children: [
              i(
                Dp,
                {
                  title: "Issued days - dye-house closing",
                  sub: "tracker lines by status; % = closed kg of plan kg",
                  chart: o.planVsClosed.length
                    ? i(Oo, { rows: o.planVsClosed }, void 0, !1, void 0, this)
                    : i(
                        S,
                        { title: "Nothing issued yet" },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                  table: i(
                    "div",
                    {
                      class: "tablewrap",
                      children: i(
                        "table",
                        {
                          class: "t",
                          children: [
                            i(
                              "thead",
                              {
                                children: i(
                                  "tr",
                                  {
                                    children: [
                                      i(
                                        "th",
                                        { children: "Day" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Lots" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Lots closed" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Lines" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Closed" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Part" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Not done" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Open" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Plan kg" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Closed kg" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "%" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              "tbody",
                              {
                                children: o.planVsClosed.map((n) =>
                                  i(
                                    "tr",
                                    {
                                      children: [
                                        i(
                                          "td",
                                          { children: I(n.date, "ddd dd-mmm") },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { class: "n", children: n.lots },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          {
                                            class: "n",
                                            children: n.lotsClosed,
                                          },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { class: "n", children: n.lines },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { class: "n", children: n.closed },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { class: "n", children: n.part },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { class: "n", children: n.notDone },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { class: "n", children: n.open },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { class: "n", children: R(n.planKg) },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          {
                                            class: "n",
                                            children: R(n.closedKg),
                                          },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { class: "n", children: fi(n.pct) },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                      ],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                                ),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "card",
                  children: [
                    i(
                      "div",
                      {
                        class: "hd",
                        children: [
                          i(
                            "h3",
                            { children: "Next 14 plan days" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "span",
                            {
                              class: "small muted",
                              children: "lots against machine capacity",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      {
                        class: "bd tablewrap",
                        children: i(
                          "table",
                          {
                            class: "t next-plan-days",
                            children: i(
                              "tbody",
                              {
                                children: o.next14.map((n) =>
                                  i(
                                    "tr",
                                    {
                                      children: [
                                        i(
                                          "td",
                                          {
                                            class: "nowrap",
                                            children: I(n.date, "ddd dd-mmm"),
                                          },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          {
                                            children: i(
                                              ki,
                                              { v: n.util },
                                              void 0,
                                              !1,
                                              void 0,
                                              this,
                                            ),
                                          },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          {
                                            class: "n",
                                            children: [n.lots, "/", n.cap],
                                          },
                                          void 0,
                                          !0,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          {
                                            class: "n muted",
                                            children: [R(n.kg), " kg"],
                                          },
                                          void 0,
                                          !0,
                                          void 0,
                                          this,
                                        ),
                                      ],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                                ),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "grid g2",
            children: [
              i(
                Dp,
                {
                  title: "Top 10 customers - pending kg",
                  sub: "lines still to dye",
                  chart: i(
                    lr,
                    {
                      rows: o.customers,
                      value: (n) => n.kg,
                      label: (n) => n.name,
                      extra: (n) => [
                        ["Pending", R(n.kg) + " kg"],
                        ["Lines", P(n.lines)],
                        ["Lots planned", P(n.lots)],
                        ["Req. date passed", P(n.over)],
                        ["Closed last 7 days", R(n.closed7) + " kg"],
                      ],
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                  table: i(
                    "div",
                    {
                      class: "tablewrap",
                      children: i(
                        "table",
                        {
                          class: "t",
                          children: [
                            i(
                              "thead",
                              {
                                children: i(
                                  "tr",
                                  {
                                    children: [
                                      i(
                                        "th",
                                        { children: "Customer" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Lines" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Kg" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Lots" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { children: "From" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { children: "To" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Overdue" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        {
                                          class: "n",
                                          children: "Closed 7d kg",
                                        },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              "tbody",
                              {
                                children: o.customers.map((n) =>
                                  i(
                                    "tr",
                                    {
                                      children: [
                                        i(
                                          "td",
                                          { children: n.name },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { class: "n", children: n.lines },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { class: "n", children: R(n.kg) },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { class: "n", children: n.lots },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { children: I(n.from, "dd-mmm") },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { children: I(n.to, "dd-mmm") },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { class: "n", children: n.over },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          {
                                            class: "n",
                                            children: R(n.closed7),
                                          },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                      ],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                                ),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                Dp,
                {
                  title: "Top 10 brands - pending kg",
                  chart: i(
                    lr,
                    {
                      rows: o.brands,
                      value: (n) => n.kg,
                      label: (n) => n.name,
                      extra: (n) => [
                        ["Pending", R(n.kg) + " kg"],
                        ["Lines", P(n.lines)],
                        ["Lots", P(n.lots)],
                        ["Req. date passed", P(n.over)],
                      ],
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                  table: i(
                    "div",
                    {
                      class: "tablewrap",
                      children: i(
                        "table",
                        {
                          class: "t",
                          children: [
                            i(
                              "thead",
                              {
                                children: i(
                                  "tr",
                                  {
                                    children: [
                                      i(
                                        "th",
                                        { children: "Brand" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Lines" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Kg" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Lots" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Overdue" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              "tbody",
                              {
                                children: o.brands.map((n) =>
                                  i(
                                    "tr",
                                    {
                                      children: [
                                        i(
                                          "td",
                                          { children: n.name },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { class: "n", children: n.lines },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { class: "n", children: R(n.kg) },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { class: "n", children: n.lots },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { class: "n", children: n.over },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                      ],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                                ),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "card",
            children: [
              i(
                "div",
                {
                  class: "hd",
                  children: i(
                    "h3",
                    { children: "Order lines by plan status" },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "bd",
                  children: i(
                    "div",
                    {
                      class: "tablewrap",
                      children: i(
                        "table",
                        {
                          class: "t",
                          children: [
                            i(
                              "thead",
                              {
                                children: i(
                                  "tr",
                                  {
                                    children: [
                                      i(
                                        "th",
                                        { children: "Status" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Lines" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                      i(
                                        "th",
                                        { class: "n", children: "Kg" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                    ],
                                  },
                                  void 0,
                                  !0,
                                  void 0,
                                  this,
                                ),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              "tbody",
                              {
                                children: o.statuses.map((n) =>
                                  i(
                                    "tr",
                                    {
                                      children: [
                                        i(
                                          "td",
                                          {
                                            children: i(
                                              M,
                                              { children: n.status },
                                              void 0,
                                              !1,
                                              void 0,
                                              this,
                                            ),
                                          },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { class: "n", children: P(n.lines) },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "td",
                                          { class: "n", children: R(n.kg) },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                      ],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                                ),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function gr({ user: p, route: a }) {
  let o = B("/api/issued"),
    [r, n] = Z(a.q.get("day") || ""),
    [v, c] = Z(""),
    [d, h] = Z(""),
    [l, f] = Z(null),
    [page, setPage] = Z(1),
    t = Qi(d, 300),
    { data: g, loading: trackerLoading, error: trackerError, reload: reloadTracker } = B(
      "/api/tracker?" + new URLSearchParams({ day: t.trim()?"":r, status: v, q: t, page }),
      [r, v, t, page],
    ),
    m = p.role === "planner",
    b = [
      {
        h: "Plan date",
        r: (w) =>
          i(
            "span",
            { class: "nowrap", children: I(w.plan_date, "dd-mmm-yyyy") },
            void 0,
            !1,
            void 0,
            this,
          ),
      },
      { h: "Lot refs", cls: "ids", r: (w) => (w.refs||"").split(",").filter(ref=>ref.trim()).map(ref=>i("button",{class:"btn small outline",onClick:()=>ci("/closings/"+w.plan_date+"?q="+encodeURIComponent(ref.trim())),children:ref.trim()},ref)) },
      { h: "Customer", cls: "wrap", r: (w) => w.cust },
      {
        h: "Order",
        r: (w) =>
          i(
            "span",
            { class: "num", children: w.ord },
            void 0,
            !1,
            void 0,
            this,
          ),
      },
      {
        h: "Order ID",
        r: (w) =>
          i(
            "span",
            { class: "num", children: w.oid },
            void 0,
            !1,
            void 0,
            this,
          ),
      },
      { h: "Manual lot no.", cls: "ids", r: (w) => w.manual_lots || w.erp_lot },
      {
        h: "Colour",
        r: (w) =>
          i(
            "span",
            {
              class: "ellipsis",
              style: { maxWidth: "160px", display: "inline-block" },
              children: w.colour,
            },
            void 0,
            !1,
            void 0,
            this,
          ),
      },
      {
        h: "Plan qty",
        n: !0,
        r: (w) =>
          i(
            X,
            {
              children: [
                P(w.plan_qty, w.uom === "PRS" ? 0 : 1),
                " ",
                i(
                  "span",
                  { class: "muted small", children: w.uom },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
      },
      { h: "Plan kg", n: !0, r: (w) => R(w.plan_kg) },
      {
        h: "Status",
        r: (w) =>
          w.stage ? i("div",{children:[w.status||"Open",i("div",{class:"muted small",children:w.stage})]}) : w.status
            ? i(M, { children: w.status }, void 0, !1, void 0, this)
            : i(
                "span",
                { class: "badge", children: "open" },
                void 0,
                !1,
                void 0,
                this,
              ),
      },
      {
        h: "Closed qty",
        n: !0,
        r: (w) =>
          w.closed_qty !== null && w.closed_qty !== void 0
            ? P(w.closed_qty, 1)
            : "",
      },
      { h: "Remarks", cls: "wrap", r: (w) => w.remarks },
      {
        h: "Planner note",
        cls: "wrap",
        r: (w) =>
          w.note
            ? i(
                "span",
                {
                  class: w.note.startsWith("NOT UPDATED")
                    ? "badge crit"
                    : "small muted",
                  children: w.note,
                },
                void 0,
                !1,
                void 0,
                this,
              )
            : "",
      },
    ];
  return i(
    "div",
    {
      children: [
        i(
          "div",
          {
            class: "toolbar",
            children: [
              i(
                "select",
                {
                  class: "input",
                  value: r,
                  onChange: (w) => { n(w.target.value); setPage(1); },
                  children: [
                    i(
                      "option",
                      { value: "", children: "All issued days" },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    (o.data ? o.data.days : []).map((w) =>
                      i(
                        "option",
                        { value: w.day, children: I(w.day, "ddd dd-mmm-yy") },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                pi,
                {
                  value: v,
                  onChange: (value) => { c(value); setPage(1); },
                  options: [
                    ["", "All"],
                    ["open", "Open"],
                    ["Closed", "Closed"],
                    ["Part closed", "Part"],
                    ["Not done", "Not done"],
                  ],
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "input",
                {
                  class: "input",
                  style: { width: "220px" },
                  placeholder: "Find ID, lot ref, lot no...",
                  value: d,
                  onInput: (w) => { h(w.target.value); setPage(1); },
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i("div", { class: "grow" }, void 0, !1, void 0, this),
              g &&
                i(
                  "span",
                  {
                    class: "small ink2",
                    children: [P(g.total ?? g.rows.length), " rows"],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
              i(
                x,
                { href: "/api/export/tracker.xlsx", children: "Excel" },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "card",
            children: trackerError
              ? i("div", { class: "toolbar", children: [trackerError, i("button", {class:"btn", onClick:reloadTracker, children:"Retry"})] })
              : !g || trackerLoading
              ? i(T, {}, void 0, !1, void 0, this)
              : i(
                  j,
                  {
                    cols: b,
                    rows: g.rows,
                    keyOf: (w) => w.id,
                    onRow: m ? f : null,
                    empty: i(
                      S,
                      {
                        icon: "tracker",
                        title: "No tracker rows",
                        children: "Rows appear when a day is issued.",
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        g && !trackerLoading && g.pages > 1 && i("div", { class: "toolbar", children: [
          i("button", {class:"btn", disabled:g.page<=1, onClick:()=>setPage(g.page-1), children:"Previous"}),
          i("span", {class:"small muted", children:`Page ${g.page} of ${g.pages}`}),
          i("button", {class:"btn", disabled:g.page>=g.pages, onClick:()=>setPage(g.page+1), children:"Next"})
        ] }),
        l && i(Go, { t: l, onClose: () => f(null) }, void 0, !1, void 0, this),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function Go({ t: p, onClose: a }) {
  let o = u(),
    [r, n] = Z({
      status: p.status || "",
      closedQty: p.closed_qty ?? "",
      closedOn: p.closed_on ? I(p.closed_on, "iso") : "",
      remarks: p.remarks || "",
      manualLots: p.manual_lots || "",
    }),
    v = (d, h) => n((l) => ({ ...l, [d]: h })),
    c = async () => {
      let d = await L("/api/tracker/edit", {
        id: p.id,
        ...r,
        closedOn: li(r.closedOn),
      });
      if (d.ok) o("Saved - plan refreshed", "ok"), C(), a();
      else o(d.error, "err");
    };
  return i(
    wi,
    {
      title: `${p.oid || p.ord} - ${I(p.plan_date, "ddd dd-mmm")}`,
      sub: p.refs,
      onClose: a,
      footer: i(
        X,
        {
          children: [
            i(U, { onClick: a, children: "Cancel" }, void 0, !1, void 0, this),
            i(
              U,
              { kind: "primary", onClick: c, children: "Save" },
              void 0,
              !1,
              void 0,
              this,
            ),
          ],
        },
        void 0,
        !0,
        void 0,
        this,
      ),
      children: i(
        "div",
        {
          class: "col gap12",
          children: [
            i(
              Li,
              {
                rows: [
                  ["Customer", p.cust],
                  ["Fabric", p.fabric],
                  ["Colour", p.colour],
                  ["Plan", `${P(p.plan_qty, 2)} ${p.uom} - ${R(p.plan_kg)} kg`],
                  ["Issued", gi(p.issued_at)],
                  [
                    "Last change",
                    p.edited_by
                      ? `${p.edited_by} ${gi(p.edited_at)} (${p.src})`
                      : "",
                  ],
                ],
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            i(
              N,
              {
                label: "Status",
                children: i(
                  pi,
                  {
                    value: r.status,
                    onChange: (d) => v("status", d),
                    options: [
                      ["", "Open"],
                      ["Closed", "Closed"],
                      ["Part closed", "Part closed"],
                      ["Not done", "Not done"],
                    ],
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            (r.status === "Part closed" || r.status === "Closed") &&
              i(
                N,
                {
                  label: `Closed qty (${p.uom})`,
                  hint: r.status === "Closed" ? "Empty = the plan qty" : "",
                  children: i(
                    "input",
                    {
                      class: "input",
                      inputMode: "decimal",
                      value: r.closedQty,
                      onInput: (d) => v("closedQty", d.target.value),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            r.status &&
              i(
                N,
                {
                  label: "Closed on",
                  children: i(
                    "input",
                    {
                      class: "input",
                      type: "date",
                      max: todayISO(),
                      value: r.closedOn,
                      onInput: (d) => v("closedOn", d.target.value),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            i(
              N,
              {
                label: "Manual lot no(s).",
                hint: "Closed with lot nos. = those lots are never planned again, even while the ERP still shows them open",
                children: i(
                  "input",
                  {
                    class: "input",
                    value: r.manualLots,
                    onInput: (d) => v("manualLots", d.target.value),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            i(
              N,
              {
                label: "Remarks",
                children: i(
                  "input",
                  {
                    class: "input",
                    value: r.remarks,
                    onInput: (d) => v("remarks", d.target.value),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
            i(
              V,
              {
                kind: "info",
                children:
                  "Confirmed dyeing actuals replace unfinished tracker estimates. Correct recorded production in Dyeing Closing.",
              },
              void 0,
              !1,
              void 0,
              this,
            ),
          ],
        },
        void 0,
        !0,
        void 0,
        this,
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
function Yi({ title: p, text: a, href: o, label: r = "Download" }) {
  return i(
    "div",
    {
      class: "card pad row gap16",
      children: [
        i(
          F,
          { n: "file", size: 28, style: { color: "var(--accent)" } },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "grow",
            children: [
              i(
                "div",
                { class: "bold", children: p },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "div",
                { class: "small muted", children: a },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          x,
          { href: o, kind: "primary", children: r },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function br() {
  let p = B("/api/plan/facets"),
    a = B("/api/issued");
  return i(
    "div",
    {
      class: "col gap16",
      style: { maxWidth: "980px" },
      children: [
        i("h3", { children: "Plan" }, void 0, !1, void 0, this),
        i(
          Yi,
          {
            title: "Full dyeing plan",
            text: "Machine plan of every day (shade colours, ready to print), lot list, customer plan, calendar, all order lines.",
            href: "/api/export/plan.xlsx",
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          Yi,
          {
            title: "Customer plan",
            text: "Every order line in dyeing scope: req. date, dye dates, lot refs, status.",
            href: "/api/export/lines.xlsx",
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          Yi,
          {
            title: "Lot list",
            text: "One row per lot with every Order ID and its qty.",
            href: "/api/export/lots.xlsx",
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "h3",
          { class: "mt8", children: "Per merchandiser" },
          void 0,
          !1,
          void 0,
          this,
        ),
        !p.data
          ? p.error?i(PlanRequestError,{message:p.error,retry:p.reload}):i(T,{})
          : p.data.merchs.length === 0
            ? i(
                "div",
                {
                  class: "muted small",
                  children:
                    "No active merchandisers. Review roles in User Management.",
                },
                void 0,
                !1,
                void 0,
                this,
              )
            : i(
                "div",
                {
                  class: "card pad row wrap gap8",
                  children: p.data.merchs.map((o) =>
                    i(
                      x,
                      {
                        href:
                          "/api/export/lines.xlsx?owners=" + encodeURIComponent(o.id),
                        children: o.name+" ("+o.loginId+")",
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
        i(
          "h3",
          { class: "mt8", children: "Issued days" },
          void 0,
          !1,
          void 0,
          this,
        ),
        a.error&&i(PlanRequestError,{message:a.error,retry:a.reload}),
        !a.data ? (!a.error&&i(T,{})) : !a.data.days.length ? i(S,{title:"No issued days"})
          : i("div",{class:"col gap8",children:a.data.days.map(day=>i("article",{class:"card pad col gap8",children:[
            i("div",{class:"row wrap gap8",children:[
              i("strong",{class:"grow",children:I(day.day,"dddd dd-mmm-yyyy")}),
              i("span",{class:"small muted",children:[day.lots," lots · ",R(day.kg)," KG"]})
            ]}),
            i("div",{class:"small muted",children:"Issued "+gi(day.at)+(day.by?" by "+day.by:"")}),
            i("div",{class:"row wrap gap4",children:[
              ["pack","Day pack"],["machine","Machine plan"],["lotmaking","Lot making"],["labdip","Lab Dip"],["closing","Closing sheet"]
            ].map(([file,label])=>i(x,{href:`/api/export/day/${day.day}/${file}.xlsx`,children:label},file))})
          ]},day.day))}),
        i(
          "h3",
          { class: "mt8", children: "Greige, finishing, re-dye, jobwork" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          Yi,
          {
            title: "Greige shortage",
            text: "Greige short fabric-wise and Order ID-wise against the stock report, and lines on hold for greige.",
            href: "/api/export/greige-short.xlsx",
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          Yi,
          {
            title: "Ready for finishing",
            text: "Dyed lots not finished yet (dyed date, manual lot no., target date) - for the finishing department.",
            href: "/api/export/finishing.xlsx",
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          Yi,
          {
            title: "Re-dye list",
            text: "Re-dyes, customer rejections and metres short, with where they are planned.",
            href: "/api/export/redye.xlsx",
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          Yi,
          {
            title: "Jobwork Excel",
            text: "Add orders, edit the current list or mark orders Closed. Upload the same Excel file.",
            href: "/api/export/jobwork.xlsx",
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "h3",
          { class: "mt8", children: "Tracker and holds" },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          Yi,
          {
            title: "Tracker",
            text: "Every issued Order ID with its closing, dyed and finished dates, balance and planner note.",
            href: "/api/export/tracker.xlsx",
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          Yi,
          {
            title: "Hold list",
            text: "Order lines on hold with reason, dates and status now.",
            href: "/api/export/holds.xlsx",
          },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
var _i = function (p, a) {
  let n = p,
    v = ap[a],
    c = null,
    d = 0,
    h = null,
    l = [],
    f = {},
    t = function (Y, W) {
      if (
        ((d = n * 4 + 17),
        (c = (function (G) {
          let K = Array(G);
          for (let O = 0; O < G; O += 1) {
            K[O] = Array(G);
            for (let Q = 0; Q < G; Q += 1) K[O][Q] = null;
          }
          return K;
        })(d)),
        g(0, 0),
        g(d - 7, 0),
        g(0, d - 7),
        w(),
        b(),
        e(Y, W),
        n >= 7)
      )
        J(Y);
      if (h == null) h = z(n, v, l);
      k(h, W);
    },
    g = function (Y, W) {
      for (let G = -1; G <= 7; G += 1) {
        if (Y + G <= -1 || d <= Y + G) continue;
        for (let K = -1; K <= 7; K += 1) {
          if (W + K <= -1 || d <= W + K) continue;
          if (
            (0 <= G && G <= 6 && (K == 0 || K == 6)) ||
            (0 <= K && K <= 6 && (G == 0 || G == 6)) ||
            (2 <= G && G <= 4 && 2 <= K && K <= 4)
          )
            c[Y + G][W + K] = !0;
          else c[Y + G][W + K] = !1;
        }
      }
    },
    m = function () {
      let Y = 0,
        W = 0;
      for (let G = 0; G < 8; G += 1) {
        t(!0, G);
        let K = Ri.getLostPoint(f);
        if (G == 0 || Y > K) (Y = K), (W = G);
      }
      return W;
    },
    b = function () {
      for (let Y = 8; Y < d - 8; Y += 1) {
        if (c[Y][6] != null) continue;
        c[Y][6] = Y % 2 == 0;
      }
      for (let Y = 8; Y < d - 8; Y += 1) {
        if (c[6][Y] != null) continue;
        c[6][Y] = Y % 2 == 0;
      }
    },
    w = function () {
      let Y = Ri.getPatternPosition(n);
      for (let W = 0; W < Y.length; W += 1)
        for (let G = 0; G < Y.length; G += 1) {
          let K = Y[W],
            O = Y[G];
          if (c[K][O] != null) continue;
          for (let Q = -2; Q <= 2; Q += 1)
            for (let q = -2; q <= 2; q += 1)
              if (Q == -2 || Q == 2 || q == -2 || q == 2 || (Q == 0 && q == 0))
                c[K + Q][O + q] = !0;
              else c[K + Q][O + q] = !1;
        }
    },
    J = function (Y) {
      let W = Ri.getBCHTypeNumber(n);
      for (let G = 0; G < 18; G += 1) {
        let K = !Y && ((W >> G) & 1) == 1;
        c[Math.floor(G / 3)][(G % 3) + d - 8 - 3] = K;
      }
      for (let G = 0; G < 18; G += 1) {
        let K = !Y && ((W >> G) & 1) == 1;
        c[(G % 3) + d - 8 - 3][Math.floor(G / 3)] = K;
      }
    },
    e = function (Y, W) {
      let G = (v << 3) | W,
        K = Ri.getBCHTypeInfo(G);
      for (let O = 0; O < 15; O += 1) {
        let Q = !Y && ((K >> O) & 1) == 1;
        if (O < 6) c[O][8] = Q;
        else if (O < 8) c[O + 1][8] = Q;
        else c[d - 15 + O][8] = Q;
      }
      for (let O = 0; O < 15; O += 1) {
        let Q = !Y && ((K >> O) & 1) == 1;
        if (O < 8) c[8][d - O - 1] = Q;
        else if (O < 9) c[8][15 - O - 1 + 1] = Q;
        else c[8][15 - O - 1] = Q;
      }
      c[d - 8][8] = !Y;
    },
    k = function (Y, W) {
      let G = -1,
        K = d - 1,
        O = 7,
        Q = 0,
        q = Ri.getMaskFunction(W);
      for (let D = d - 1; D > 0; D -= 2) {
        if (D == 6) D -= 1;
        while (!0) {
          for (let ai = 0; ai < 2; ai += 1)
            if (c[K][D - ai] == null) {
              let oi = !1;
              if (Q < Y.length) oi = ((Y[Q] >>> O) & 1) == 1;
              if (q(K, D - ai)) oi = !oi;
              if (((c[K][D - ai] = oi), (O -= 1), O == -1)) (Q += 1), (O = 7);
            }
          if (((K += G), K < 0 || d <= K)) {
            (K -= G), (G = -G);
            break;
          }
        }
      }
    },
    $ = function (Y, W) {
      let G = 0,
        K = 0,
        O = 0,
        Q = Array(W.length),
        q = Array(W.length);
      for (let _ = 0; _ < W.length; _ += 1) {
        let H = W[_].dataCount,
          mi = W[_].totalCount - H;
        (K = Math.max(K, H)), (O = Math.max(O, mi)), (Q[_] = Array(H));
        for (let Oi = 0; Oi < Q[_].length; Oi += 1)
          Q[_][Oi] = 255 & Y.getBuffer()[Oi + G];
        G += H;
        let Kp = Ri.getErrorCorrectPolynomial(mi),
          pa = rp(Q[_], Kp.getLength() - 1).mod(Kp);
        q[_] = Array(Kp.getLength() - 1);
        for (let Oi = 0; Oi < q[_].length; Oi += 1) {
          let aa = Oi + pa.getLength() - q[_].length;
          q[_][Oi] = aa >= 0 ? pa.getAt(aa) : 0;
        }
      }
      let D = 0;
      for (let _ = 0; _ < W.length; _ += 1) D += W[_].totalCount;
      let ai = Array(D),
        oi = 0;
      for (let _ = 0; _ < K; _ += 1)
        for (let H = 0; H < W.length; H += 1)
          if (_ < Q[H].length) (ai[oi] = Q[H][_]), (oi += 1);
      for (let _ = 0; _ < O; _ += 1)
        for (let H = 0; H < W.length; H += 1)
          if (_ < q[H].length) (ai[oi] = q[H][_]), (oi += 1);
      return ai;
    },
    z = function (Y, W, G) {
      let K = fr.getRSBlocks(Y, W),
        O = wr();
      for (let q = 0; q < G.length; q += 1) {
        let D = G[q];
        O.put(D.getMode(), 4),
          O.put(D.getLength(), Ri.getLengthInBits(D.getMode(), Y)),
          D.write(O);
      }
      let Q = 0;
      for (let q = 0; q < K.length; q += 1) Q += K[q].dataCount;
      if (O.getLengthInBits() > Q * 8)
        throw (
          "code length overflow. (" + O.getLengthInBits() + ">" + Q * 8 + ")"
        );
      if (O.getLengthInBits() + 4 <= Q * 8) O.put(0, 4);
      while (O.getLengthInBits() % 8 != 0) O.putBit(!1);
      while (!0) {
        if (O.getLengthInBits() >= Q * 8) break;
        if ((O.put(236, 8), O.getLengthInBits() >= Q * 8)) break;
        O.put(17, 8);
      }
      return $(O, K);
    };
  (f.addData = function (Y, W) {
    W = W || "Byte";
    let G = null;
    switch (W) {
      case "Numeric":
        G = Ko(Y);
        break;
      case "Alphanumeric":
        G = Uo(Y);
        break;
      case "Byte":
        G = Xo(Y);
        break;
      case "Kanji":
        G = Io(Y);
        break;
      default:
        throw "mode:" + W;
    }
    l.push(G), (h = null);
  }),
    (f.isDark = function (Y, W) {
      if (Y < 0 || d <= Y || W < 0 || d <= W) throw Y + "," + W;
      return c[Y][W];
    }),
    (f.getModuleCount = function () {
      return d;
    }),
    (f.make = function () {
      if (n < 1) {
        let Y = 1;
        for (; Y < 40; Y++) {
          let W = fr.getRSBlocks(Y, v),
            G = wr();
          for (let O = 0; O < l.length; O++) {
            let Q = l[O];
            G.put(Q.getMode(), 4),
              G.put(Q.getLength(), Ri.getLengthInBits(Q.getMode(), Y)),
              Q.write(G);
          }
          let K = 0;
          for (let O = 0; O < W.length; O++) K += W[O].dataCount;
          if (G.getLengthInBits() <= K * 8) break;
        }
        n = Y;
      }
      t(!1, m());
    }),
    (f.createTableTag = function (Y, W) {
      (Y = Y || 2), (W = typeof W > "u" ? Y * 4 : W);
      let G = "";
      (G += '<table style="'),
        (G += " border-width: 0px; border-style: none;"),
        (G += " border-collapse: collapse;"),
        (G += " padding: 0px; margin: " + W + "px;"),
        (G += '">'),
        (G += "<tbody>");
      for (let K = 0; K < f.getModuleCount(); K += 1) {
        G += "<tr>";
        for (let O = 0; O < f.getModuleCount(); O += 1)
          (G += '<td style="'),
            (G += " border-width: 0px; border-style: none;"),
            (G += " border-collapse: collapse;"),
            (G += " padding: 0px; margin: 0px;"),
            (G += " width: " + Y + "px;"),
            (G += " height: " + Y + "px;"),
            (G += " background-color: "),
            (G += f.isDark(K, O) ? "#000000" : "#ffffff"),
            (G += ";"),
            (G += '"/>');
        G += "</tr>";
      }
      return (G += "</tbody>"), (G += "</table>"), G;
    }),
    (f.createSvgTag = function (Y, W, G, K) {
      let O = {};
      if (typeof arguments[0] == "object")
        (O = arguments[0]),
          (Y = O.cellSize),
          (W = O.margin),
          (G = O.alt),
          (K = O.title);
      (Y = Y || 2),
        (W = typeof W > "u" ? Y * 4 : W),
        (G = typeof G === "string" ? { text: G } : G || {}),
        (G.text = G.text || null),
        (G.id = G.text ? G.id || "qrcode-description" : null),
        (K = typeof K === "string" ? { text: K } : K || {}),
        (K.text = K.text || null),
        (K.id = K.text ? K.id || "qrcode-title" : null);
      let Q = f.getModuleCount() * Y + W * 2,
        q,
        D,
        ai,
        oi,
        _ = "",
        H;
      (H = "l" + Y + ",0 0," + Y + " -" + Y + ",0 0,-" + Y + "z "),
        (_ += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"'),
        (_ += !O.scalable ? ' width="' + Q + 'px" height="' + Q + 'px"' : ""),
        (_ += ' viewBox="0 0 ' + Q + " " + Q + '" '),
        (_ += ' preserveAspectRatio="xMinYMin meet"'),
        (_ +=
          K.text || G.text
            ? ' role="img" aria-labelledby="' +
              y([K.id, G.id].join(" ").trim()) +
              '"'
            : ""),
        (_ += ">"),
        (_ += K.text
          ? '<title id="' + y(K.id) + '">' + y(K.text) + "</title>"
          : ""),
        (_ += G.text
          ? '<description id="' + y(G.id) + '">' + y(G.text) + "</description>"
          : ""),
        (_ += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>'),
        (_ += '<path d="');
      for (ai = 0; ai < f.getModuleCount(); ai += 1) {
        oi = ai * Y + W;
        for (q = 0; q < f.getModuleCount(); q += 1)
          if (f.isDark(ai, q)) (D = q * Y + W), (_ += "M" + D + "," + oi + H);
      }
      return (_ += '" stroke="transparent" fill="black"/>'), (_ += "</svg>"), _;
    }),
    (f.createDataURL = function (Y, W) {
      (Y = Y || 2), (W = typeof W > "u" ? Y * 4 : W);
      let G = f.getModuleCount() * Y + W * 2,
        K = W,
        O = G - W;
      return Ho(G, G, function (Q, q) {
        if (K <= Q && Q < O && K <= q && q < O) {
          let D = Math.floor((Q - K) / Y),
            ai = Math.floor((q - K) / Y);
          return f.isDark(ai, D) ? 0 : 1;
        } else return 1;
      });
    }),
    (f.createImgTag = function (Y, W, G) {
      (Y = Y || 2), (W = typeof W > "u" ? Y * 4 : W);
      let K = f.getModuleCount() * Y + W * 2,
        O = "";
      if (
        ((O += "<img"),
        (O += ' src="'),
        (O += f.createDataURL(Y, W)),
        (O += '"'),
        (O += ' width="'),
        (O += K),
        (O += '"'),
        (O += ' height="'),
        (O += K),
        (O += '"'),
        G)
      )
        (O += ' alt="'), (O += y(G)), (O += '"');
      return (O += "/>"), O;
    });
  let y = function (Y) {
      let W = "";
      for (let G = 0; G < Y.length; G += 1) {
        let K = Y.charAt(G);
        switch (K) {
          case "<":
            W += "&lt;";
            break;
          case ">":
            W += "&gt;";
            break;
          case "&":
            W += "&amp;";
            break;
          case '"':
            W += "&quot;";
            break;
          default:
            W += K;
            break;
        }
      }
      return W;
    },
    A = function (Y) {
      Y = typeof Y > "u" ? 2 : Y;
      let G = f.getModuleCount() * 1 + Y * 2,
        K = Y,
        O = G - Y,
        Q,
        q,
        D,
        ai,
        oi,
        _ = { "██": "█", "█ ": "▀", " █": "▄", "  ": " " },
        H = { "██": "▀", "█ ": "▀", " █": " ", "  ": " " },
        mi = "";
      for (Q = 0; Q < G; Q += 2) {
        (D = Math.floor((Q - K) / 1)), (ai = Math.floor((Q + 1 - K) / 1));
        for (q = 0; q < G; q += 1) {
          if (
            ((oi = "█"),
            K <= q &&
              q < O &&
              K <= Q &&
              Q < O &&
              f.isDark(D, Math.floor((q - K) / 1)))
          )
            oi = " ";
          if (
            K <= q &&
            q < O &&
            K <= Q + 1 &&
            Q + 1 < O &&
            f.isDark(ai, Math.floor((q - K) / 1))
          )
            oi += " ";
          else oi += "█";
          mi += Y < 1 && Q + 1 >= O ? H[oi] : _[oi];
        }
        mi += `
`;
      }
      if (G % 2 && Y > 0)
        return mi.substring(0, mi.length - G - 1) + Array(G + 1).join("▀");
      return mi.substring(0, mi.length - 1);
    };
  return (
    (f.createASCII = function (Y, W) {
      if (((Y = Y || 1), Y < 2)) return A(W);
      (Y -= 1), (W = typeof W > "u" ? Y * 2 : W);
      let G = f.getModuleCount() * Y + W * 2,
        K = W,
        O = G - W,
        Q,
        q,
        D,
        ai,
        oi = Array(Y + 1).join("██"),
        _ = Array(Y + 1).join("  "),
        H = "",
        mi = "";
      for (Q = 0; Q < G; Q += 1) {
        (D = Math.floor((Q - K) / Y)), (mi = "");
        for (q = 0; q < G; q += 1) {
          if (
            ((ai = 1),
            K <= q &&
              q < O &&
              K <= Q &&
              Q < O &&
              f.isDark(D, Math.floor((q - K) / Y)))
          )
            ai = 0;
          mi += ai ? oi : _;
        }
        for (D = 0; D < Y; D += 1)
          H +=
            mi +
            `
`;
      }
      return H.substring(0, H.length - 1);
    }),
    (f.renderTo2dContext = function (Y, W) {
      W = W || 2;
      let G = f.getModuleCount();
      for (let K = 0; K < G; K++)
        for (let O = 0; O < G; O++)
          (Y.fillStyle = f.isDark(K, O) ? "black" : "white"),
            Y.fillRect(O * W, K * W, W, W);
    }),
    f
  );
};
_i.stringToBytes = function (p) {
  let a = [];
  for (let o = 0; o < p.length; o += 1) {
    let r = p.charCodeAt(o);
    a.push(r & 255);
  }
  return a;
};
_i.createStringToBytes = function (p, a) {
  let o = (function () {
      let n = Ao(p),
        v = function () {
          let h = n.read();
          if (h == -1) throw "eof";
          return h;
        },
        c = 0,
        d = {};
      while (!0) {
        let h = n.read();
        if (h == -1) break;
        let l = v(),
          f = v(),
          t = v(),
          g = String.fromCharCode((h << 8) | l),
          m = (f << 8) | t;
        (d[g] = m), (c += 1);
      }
      if (c != a) throw c + " != " + a;
      return d;
    })(),
    r = 63;
  return function (n) {
    let v = [];
    for (let c = 0; c < n.length; c += 1) {
      let d = n.charCodeAt(c);
      if (d < 128) v.push(d);
      else {
        let h = o[n.charAt(c)];
        if (typeof h == "number")
          if ((h & 255) == h) v.push(h);
          else v.push(h >>> 8), v.push(h & 255);
        else v.push(63);
      }
    }
    return v;
  };
};
var bi = {
    MODE_NUMBER: 1,
    MODE_ALPHA_NUM: 2,
    MODE_8BIT_BYTE: 4,
    MODE_KANJI: 8,
  },
  ap = { L: 1, M: 0, Q: 3, H: 2 },
  Pi = {
    PATTERN000: 0,
    PATTERN001: 1,
    PATTERN010: 2,
    PATTERN011: 3,
    PATTERN100: 4,
    PATTERN101: 5,
    PATTERN110: 6,
    PATTERN111: 7,
  },
  Ri = (function () {
    let p = [
        [],
        [6, 18],
        [6, 22],
        [6, 26],
        [6, 30],
        [6, 34],
        [6, 22, 38],
        [6, 24, 42],
        [6, 26, 46],
        [6, 28, 50],
        [6, 30, 54],
        [6, 32, 58],
        [6, 34, 62],
        [6, 26, 46, 66],
        [6, 26, 48, 70],
        [6, 26, 50, 74],
        [6, 30, 54, 78],
        [6, 30, 56, 82],
        [6, 30, 58, 86],
        [6, 34, 62, 90],
        [6, 28, 50, 72, 94],
        [6, 26, 50, 74, 98],
        [6, 30, 54, 78, 102],
        [6, 28, 54, 80, 106],
        [6, 32, 58, 84, 110],
        [6, 30, 58, 86, 114],
        [6, 34, 62, 90, 118],
        [6, 26, 50, 74, 98, 122],
        [6, 30, 54, 78, 102, 126],
        [6, 26, 52, 78, 104, 130],
        [6, 30, 56, 82, 108, 134],
        [6, 34, 60, 86, 112, 138],
        [6, 30, 58, 86, 114, 142],
        [6, 34, 62, 90, 118, 146],
        [6, 30, 54, 78, 102, 126, 150],
        [6, 24, 50, 76, 102, 128, 154],
        [6, 28, 54, 80, 106, 132, 158],
        [6, 32, 58, 84, 110, 136, 162],
        [6, 26, 54, 82, 110, 138, 166],
        [6, 30, 58, 86, 114, 142, 170],
      ],
      a = 1335,
      o = 7973,
      r = 21522,
      n = {},
      v = function (c) {
        let d = 0;
        while (c != 0) (d += 1), (c >>>= 1);
        return d;
      };
    return (
      (n.getBCHTypeInfo = function (c) {
        let d = c << 10;
        while (v(d) - v(1335) >= 0) d ^= 1335 << (v(d) - v(1335));
        return ((c << 10) | d) ^ 21522;
      }),
      (n.getBCHTypeNumber = function (c) {
        let d = c << 12;
        while (v(d) - v(7973) >= 0) d ^= 7973 << (v(d) - v(7973));
        return (c << 12) | d;
      }),
      (n.getPatternPosition = function (c) {
        return p[c - 1];
      }),
      (n.getMaskFunction = function (c) {
        switch (c) {
          case Pi.PATTERN000:
            return function (d, h) {
              return (d + h) % 2 == 0;
            };
          case Pi.PATTERN001:
            return function (d, h) {
              return d % 2 == 0;
            };
          case Pi.PATTERN010:
            return function (d, h) {
              return h % 3 == 0;
            };
          case Pi.PATTERN011:
            return function (d, h) {
              return (d + h) % 3 == 0;
            };
          case Pi.PATTERN100:
            return function (d, h) {
              return (Math.floor(d / 2) + Math.floor(h / 3)) % 2 == 0;
            };
          case Pi.PATTERN101:
            return function (d, h) {
              return ((d * h) % 2) + ((d * h) % 3) == 0;
            };
          case Pi.PATTERN110:
            return function (d, h) {
              return (((d * h) % 2) + ((d * h) % 3)) % 2 == 0;
            };
          case Pi.PATTERN111:
            return function (d, h) {
              return (((d * h) % 3) + ((d + h) % 2)) % 2 == 0;
            };
          default:
            throw "bad maskPattern:" + c;
        }
      }),
      (n.getErrorCorrectPolynomial = function (c) {
        let d = rp([1], 0);
        for (let h = 0; h < c; h += 1) d = d.multiply(rp([1, Ni.gexp(h)], 0));
        return d;
      }),
      (n.getLengthInBits = function (c, d) {
        if (1 <= d && d < 10)
          switch (c) {
            case bi.MODE_NUMBER:
              return 10;
            case bi.MODE_ALPHA_NUM:
              return 9;
            case bi.MODE_8BIT_BYTE:
              return 8;
            case bi.MODE_KANJI:
              return 8;
            default:
              throw "mode:" + c;
          }
        else if (d < 27)
          switch (c) {
            case bi.MODE_NUMBER:
              return 12;
            case bi.MODE_ALPHA_NUM:
              return 11;
            case bi.MODE_8BIT_BYTE:
              return 16;
            case bi.MODE_KANJI:
              return 10;
            default:
              throw "mode:" + c;
          }
        else if (d < 41)
          switch (c) {
            case bi.MODE_NUMBER:
              return 14;
            case bi.MODE_ALPHA_NUM:
              return 13;
            case bi.MODE_8BIT_BYTE:
              return 16;
            case bi.MODE_KANJI:
              return 12;
            default:
              throw "mode:" + c;
          }
        else throw "type:" + d;
      }),
      (n.getLostPoint = function (c) {
        let d = c.getModuleCount(),
          h = 0;
        for (let t = 0; t < d; t += 1)
          for (let g = 0; g < d; g += 1) {
            let m = 0,
              b = c.isDark(t, g);
            for (let w = -1; w <= 1; w += 1) {
              if (t + w < 0 || d <= t + w) continue;
              for (let J = -1; J <= 1; J += 1) {
                if (g + J < 0 || d <= g + J) continue;
                if (w == 0 && J == 0) continue;
                if (b == c.isDark(t + w, g + J)) m += 1;
              }
            }
            if (m > 5) h += 3 + m - 5;
          }
        for (let t = 0; t < d - 1; t += 1)
          for (let g = 0; g < d - 1; g += 1) {
            let m = 0;
            if (c.isDark(t, g)) m += 1;
            if (c.isDark(t + 1, g)) m += 1;
            if (c.isDark(t, g + 1)) m += 1;
            if (c.isDark(t + 1, g + 1)) m += 1;
            if (m == 0 || m == 4) h += 3;
          }
        for (let t = 0; t < d; t += 1)
          for (let g = 0; g < d - 6; g += 1)
            if (
              c.isDark(t, g) &&
              !c.isDark(t, g + 1) &&
              c.isDark(t, g + 2) &&
              c.isDark(t, g + 3) &&
              c.isDark(t, g + 4) &&
              !c.isDark(t, g + 5) &&
              c.isDark(t, g + 6)
            )
              h += 40;
        for (let t = 0; t < d; t += 1)
          for (let g = 0; g < d - 6; g += 1)
            if (
              c.isDark(g, t) &&
              !c.isDark(g + 1, t) &&
              c.isDark(g + 2, t) &&
              c.isDark(g + 3, t) &&
              c.isDark(g + 4, t) &&
              !c.isDark(g + 5, t) &&
              c.isDark(g + 6, t)
            )
              h += 40;
        let l = 0;
        for (let t = 0; t < d; t += 1)
          for (let g = 0; g < d; g += 1) if (c.isDark(g, t)) l += 1;
        let f = Math.abs((100 * l) / d / d - 50) / 5;
        return (h += f * 10), h;
      }),
      n
    );
  })(),
  Ni = (function () {
    let p = Array(256),
      a = Array(256);
    for (let r = 0; r < 8; r += 1) p[r] = 1 << r;
    for (let r = 8; r < 256; r += 1)
      p[r] = p[r - 4] ^ p[r - 5] ^ p[r - 6] ^ p[r - 8];
    for (let r = 0; r < 255; r += 1) a[p[r]] = r;
    let o = {};
    return (
      (o.glog = function (r) {
        if (r < 1) throw "glog(" + r + ")";
        return a[r];
      }),
      (o.gexp = function (r) {
        while (r < 0) r += 255;
        while (r >= 256) r -= 255;
        return p[r];
      }),
      o
    );
  })(),
  rp = function (p, a) {
    if (typeof p.length > "u") throw p.length + "/" + a;
    let o = (function () {
        let n = 0;
        while (n < p.length && p[n] == 0) n += 1;
        let v = Array(p.length - n + a);
        for (let c = 0; c < p.length - n; c += 1) v[c] = p[c + n];
        return v;
      })(),
      r = {};
    return (
      (r.getAt = function (n) {
        return o[n];
      }),
      (r.getLength = function () {
        return o.length;
      }),
      (r.multiply = function (n) {
        let v = Array(r.getLength() + n.getLength() - 1);
        for (let c = 0; c < r.getLength(); c += 1)
          for (let d = 0; d < n.getLength(); d += 1)
            v[c + d] ^= Ni.gexp(Ni.glog(r.getAt(c)) + Ni.glog(n.getAt(d)));
        return rp(v, 0);
      }),
      (r.mod = function (n) {
        if (r.getLength() - n.getLength() < 0) return r;
        let v = Ni.glog(r.getAt(0)) - Ni.glog(n.getAt(0)),
          c = Array(r.getLength());
        for (let d = 0; d < r.getLength(); d += 1) c[d] = r.getAt(d);
        for (let d = 0; d < n.getLength(); d += 1)
          c[d] ^= Ni.gexp(Ni.glog(n.getAt(d)) + v);
        return rp(c, 0).mod(n);
      }),
      r
    );
  },
  fr = (function () {
    let p = [
        [1, 26, 19],
        [1, 26, 16],
        [1, 26, 13],
        [1, 26, 9],
        [1, 44, 34],
        [1, 44, 28],
        [1, 44, 22],
        [1, 44, 16],
        [1, 70, 55],
        [1, 70, 44],
        [2, 35, 17],
        [2, 35, 13],
        [1, 100, 80],
        [2, 50, 32],
        [2, 50, 24],
        [4, 25, 9],
        [1, 134, 108],
        [2, 67, 43],
        [2, 33, 15, 2, 34, 16],
        [2, 33, 11, 2, 34, 12],
        [2, 86, 68],
        [4, 43, 27],
        [4, 43, 19],
        [4, 43, 15],
        [2, 98, 78],
        [4, 49, 31],
        [2, 32, 14, 4, 33, 15],
        [4, 39, 13, 1, 40, 14],
        [2, 121, 97],
        [2, 60, 38, 2, 61, 39],
        [4, 40, 18, 2, 41, 19],
        [4, 40, 14, 2, 41, 15],
        [2, 146, 116],
        [3, 58, 36, 2, 59, 37],
        [4, 36, 16, 4, 37, 17],
        [4, 36, 12, 4, 37, 13],
        [2, 86, 68, 2, 87, 69],
        [4, 69, 43, 1, 70, 44],
        [6, 43, 19, 2, 44, 20],
        [6, 43, 15, 2, 44, 16],
        [4, 101, 81],
        [1, 80, 50, 4, 81, 51],
        [4, 50, 22, 4, 51, 23],
        [3, 36, 12, 8, 37, 13],
        [2, 116, 92, 2, 117, 93],
        [6, 58, 36, 2, 59, 37],
        [4, 46, 20, 6, 47, 21],
        [7, 42, 14, 4, 43, 15],
        [4, 133, 107],
        [8, 59, 37, 1, 60, 38],
        [8, 44, 20, 4, 45, 21],
        [12, 33, 11, 4, 34, 12],
        [3, 145, 115, 1, 146, 116],
        [4, 64, 40, 5, 65, 41],
        [11, 36, 16, 5, 37, 17],
        [11, 36, 12, 5, 37, 13],
        [5, 109, 87, 1, 110, 88],
        [5, 65, 41, 5, 66, 42],
        [5, 54, 24, 7, 55, 25],
        [11, 36, 12, 7, 37, 13],
        [5, 122, 98, 1, 123, 99],
        [7, 73, 45, 3, 74, 46],
        [15, 43, 19, 2, 44, 20],
        [3, 45, 15, 13, 46, 16],
        [1, 135, 107, 5, 136, 108],
        [10, 74, 46, 1, 75, 47],
        [1, 50, 22, 15, 51, 23],
        [2, 42, 14, 17, 43, 15],
        [5, 150, 120, 1, 151, 121],
        [9, 69, 43, 4, 70, 44],
        [17, 50, 22, 1, 51, 23],
        [2, 42, 14, 19, 43, 15],
        [3, 141, 113, 4, 142, 114],
        [3, 70, 44, 11, 71, 45],
        [17, 47, 21, 4, 48, 22],
        [9, 39, 13, 16, 40, 14],
        [3, 135, 107, 5, 136, 108],
        [3, 67, 41, 13, 68, 42],
        [15, 54, 24, 5, 55, 25],
        [15, 43, 15, 10, 44, 16],
        [4, 144, 116, 4, 145, 117],
        [17, 68, 42],
        [17, 50, 22, 6, 51, 23],
        [19, 46, 16, 6, 47, 17],
        [2, 139, 111, 7, 140, 112],
        [17, 74, 46],
        [7, 54, 24, 16, 55, 25],
        [34, 37, 13],
        [4, 151, 121, 5, 152, 122],
        [4, 75, 47, 14, 76, 48],
        [11, 54, 24, 14, 55, 25],
        [16, 45, 15, 14, 46, 16],
        [6, 147, 117, 4, 148, 118],
        [6, 73, 45, 14, 74, 46],
        [11, 54, 24, 16, 55, 25],
        [30, 46, 16, 2, 47, 17],
        [8, 132, 106, 4, 133, 107],
        [8, 75, 47, 13, 76, 48],
        [7, 54, 24, 22, 55, 25],
        [22, 45, 15, 13, 46, 16],
        [10, 142, 114, 2, 143, 115],
        [19, 74, 46, 4, 75, 47],
        [28, 50, 22, 6, 51, 23],
        [33, 46, 16, 4, 47, 17],
        [8, 152, 122, 4, 153, 123],
        [22, 73, 45, 3, 74, 46],
        [8, 53, 23, 26, 54, 24],
        [12, 45, 15, 28, 46, 16],
        [3, 147, 117, 10, 148, 118],
        [3, 73, 45, 23, 74, 46],
        [4, 54, 24, 31, 55, 25],
        [11, 45, 15, 31, 46, 16],
        [7, 146, 116, 7, 147, 117],
        [21, 73, 45, 7, 74, 46],
        [1, 53, 23, 37, 54, 24],
        [19, 45, 15, 26, 46, 16],
        [5, 145, 115, 10, 146, 116],
        [19, 75, 47, 10, 76, 48],
        [15, 54, 24, 25, 55, 25],
        [23, 45, 15, 25, 46, 16],
        [13, 145, 115, 3, 146, 116],
        [2, 74, 46, 29, 75, 47],
        [42, 54, 24, 1, 55, 25],
        [23, 45, 15, 28, 46, 16],
        [17, 145, 115],
        [10, 74, 46, 23, 75, 47],
        [10, 54, 24, 35, 55, 25],
        [19, 45, 15, 35, 46, 16],
        [17, 145, 115, 1, 146, 116],
        [14, 74, 46, 21, 75, 47],
        [29, 54, 24, 19, 55, 25],
        [11, 45, 15, 46, 46, 16],
        [13, 145, 115, 6, 146, 116],
        [14, 74, 46, 23, 75, 47],
        [44, 54, 24, 7, 55, 25],
        [59, 46, 16, 1, 47, 17],
        [12, 151, 121, 7, 152, 122],
        [12, 75, 47, 26, 76, 48],
        [39, 54, 24, 14, 55, 25],
        [22, 45, 15, 41, 46, 16],
        [6, 151, 121, 14, 152, 122],
        [6, 75, 47, 34, 76, 48],
        [46, 54, 24, 10, 55, 25],
        [2, 45, 15, 64, 46, 16],
        [17, 152, 122, 4, 153, 123],
        [29, 74, 46, 14, 75, 47],
        [49, 54, 24, 10, 55, 25],
        [24, 45, 15, 46, 46, 16],
        [4, 152, 122, 18, 153, 123],
        [13, 74, 46, 32, 75, 47],
        [48, 54, 24, 14, 55, 25],
        [42, 45, 15, 32, 46, 16],
        [20, 147, 117, 4, 148, 118],
        [40, 75, 47, 7, 76, 48],
        [43, 54, 24, 22, 55, 25],
        [10, 45, 15, 67, 46, 16],
        [19, 148, 118, 6, 149, 119],
        [18, 75, 47, 31, 76, 48],
        [34, 54, 24, 34, 55, 25],
        [20, 45, 15, 61, 46, 16],
      ],
      a = function (n, v) {
        let c = {};
        return (c.totalCount = n), (c.dataCount = v), c;
      },
      o = {},
      r = function (n, v) {
        switch (v) {
          case ap.L:
            return p[(n - 1) * 4 + 0];
          case ap.M:
            return p[(n - 1) * 4 + 1];
          case ap.Q:
            return p[(n - 1) * 4 + 2];
          case ap.H:
            return p[(n - 1) * 4 + 3];
          default:
            return;
        }
      };
    return (
      (o.getRSBlocks = function (n, v) {
        let c = r(n, v);
        if (typeof c > "u")
          throw "bad rs block @ typeNumber:" + n + "/errorCorrectionLevel:" + v;
        let d = c.length / 3,
          h = [];
        for (let l = 0; l < d; l += 1) {
          let f = c[l * 3 + 0],
            t = c[l * 3 + 1],
            g = c[l * 3 + 2];
          for (let m = 0; m < f; m += 1) h.push(a(t, g));
        }
        return h;
      }),
      o
    );
  })(),
  wr = function () {
    let p = [],
      a = 0,
      o = {};
    return (
      (o.getBuffer = function () {
        return p;
      }),
      (o.getAt = function (r) {
        let n = Math.floor(r / 8);
        return ((p[n] >>> (7 - (r % 8))) & 1) == 1;
      }),
      (o.put = function (r, n) {
        for (let v = 0; v < n; v += 1) o.putBit(((r >>> (n - v - 1)) & 1) == 1);
      }),
      (o.getLengthInBits = function () {
        return a;
      }),
      (o.putBit = function (r) {
        let n = Math.floor(a / 8);
        if (p.length <= n) p.push(0);
        if (r) p[n] |= 128 >>> a % 8;
        a += 1;
      }),
      o
    );
  },
  Ko = function (p) {
    let a = bi.MODE_NUMBER,
      o = p,
      r = {};
    (r.getMode = function () {
      return a;
    }),
      (r.getLength = function (c) {
        return o.length;
      }),
      (r.write = function (c) {
        let d = o,
          h = 0;
        while (h + 2 < d.length) c.put(n(d.substring(h, h + 3)), 10), (h += 3);
        if (h < d.length) {
          if (d.length - h == 1) c.put(n(d.substring(h, h + 1)), 4);
          else if (d.length - h == 2) c.put(n(d.substring(h, h + 2)), 7);
        }
      });
    let n = function (c) {
        let d = 0;
        for (let h = 0; h < c.length; h += 1) d = d * 10 + v(c.charAt(h));
        return d;
      },
      v = function (c) {
        if ("0" <= c && c <= "9") return c.charCodeAt(0) - 48;
        throw "illegal char :" + c;
      };
    return r;
  },
  Uo = function (p) {
    let a = bi.MODE_ALPHA_NUM,
      o = p,
      r = {};
    (r.getMode = function () {
      return a;
    }),
      (r.getLength = function (v) {
        return o.length;
      }),
      (r.write = function (v) {
        let c = o,
          d = 0;
        while (d + 1 < c.length)
          v.put(n(c.charAt(d)) * 45 + n(c.charAt(d + 1)), 11), (d += 2);
        if (d < c.length) v.put(n(c.charAt(d)), 6);
      });
    let n = function (v) {
      if ("0" <= v && v <= "9") return v.charCodeAt(0) - 48;
      else if ("A" <= v && v <= "Z") return v.charCodeAt(0) - 65 + 10;
      else
        switch (v) {
          case " ":
            return 36;
          case "$":
            return 37;
          case "%":
            return 38;
          case "*":
            return 39;
          case "+":
            return 40;
          case "-":
            return 41;
          case ".":
            return 42;
          case "/":
            return 43;
          case ":":
            return 44;
          default:
            throw "illegal char :" + v;
        }
    };
    return r;
  },
  Xo = function (p) {
    let a = bi.MODE_8BIT_BYTE,
      o = p,
      r = _i.stringToBytes(p),
      n = {};
    return (
      (n.getMode = function () {
        return a;
      }),
      (n.getLength = function (v) {
        return r.length;
      }),
      (n.write = function (v) {
        for (let c = 0; c < r.length; c += 1) v.put(r[c], 8);
      }),
      n
    );
  },
  Io = function (p) {
    let a = bi.MODE_KANJI,
      o = p,
      r = _i.stringToBytes;
    (function (c, d) {
      let h = r(c);
      if (h.length != 2 || ((h[0] << 8) | h[1]) != d)
        throw "sjis not supported.";
    })("友", 38726);
    let n = r(p),
      v = {};
    return (
      (v.getMode = function () {
        return a;
      }),
      (v.getLength = function (c) {
        return ~~(n.length / 2);
      }),
      (v.write = function (c) {
        let d = n,
          h = 0;
        while (h + 1 < d.length) {
          let l = ((255 & d[h]) << 8) | (255 & d[h + 1]);
          if (33088 <= l && l <= 40956) l -= 33088;
          else if (57408 <= l && l <= 60351) l -= 49472;
          else throw "illegal char at " + (h + 1) + "/" + l;
          (l = ((l >>> 8) & 255) * 192 + (l & 255)), c.put(l, 13), (h += 2);
        }
        if (h < d.length) throw "illegal char at " + (h + 1);
      }),
      v
    );
  },
  mr = function () {
    let p = [],
      a = {};
    return (
      (a.writeByte = function (o) {
        p.push(o & 255);
      }),
      (a.writeShort = function (o) {
        a.writeByte(o), a.writeByte(o >>> 8);
      }),
      (a.writeBytes = function (o, r, n) {
        (r = r || 0), (n = n || o.length);
        for (let v = 0; v < n; v += 1) a.writeByte(o[v + r]);
      }),
      (a.writeString = function (o) {
        for (let r = 0; r < o.length; r += 1) a.writeByte(o.charCodeAt(r));
      }),
      (a.toByteArray = function () {
        return p;
      }),
      (a.toString = function () {
        let o = "";
        o += "[";
        for (let r = 0; r < p.length; r += 1) {
          if (r > 0) o += ",";
          o += p[r];
        }
        return (o += "]"), o;
      }),
      a
    );
  },
  yo = function () {
    let p = 0,
      a = 0,
      o = 0,
      r = "",
      n = {},
      v = function (d) {
        r += String.fromCharCode(c(d & 63));
      },
      c = function (d) {
        if (d < 0) throw "n:" + d;
        else if (d < 26) return 65 + d;
        else if (d < 52) return 97 + (d - 26);
        else if (d < 62) return 48 + (d - 52);
        else if (d == 62) return 43;
        else if (d == 63) return 47;
        else throw "n:" + d;
      };
    return (
      (n.writeByte = function (d) {
        (p = (p << 8) | (d & 255)), (a += 8), (o += 1);
        while (a >= 6) v(p >>> (a - 6)), (a -= 6);
      }),
      (n.flush = function () {
        if (a > 0) v(p << (6 - a)), (p = 0), (a = 0);
        if (o % 3 != 0) {
          let d = 3 - (o % 3);
          for (let h = 0; h < d; h += 1) r += "=";
        }
      }),
      (n.toString = function () {
        return r;
      }),
      n
    );
  },
  Ao = function (p) {
    let a = p,
      o = 0,
      r = 0,
      n = 0,
      v = {};
    v.read = function () {
      while (n < 8) {
        if (o >= a.length) {
          if (n == 0) return -1;
          throw "unexpected end of file./" + n;
        }
        let h = a.charAt(o);
        if (((o += 1), h == "=")) return (n = 0), -1;
        else if (h.match(/^\s$/)) continue;
        (r = (r << 6) | c(h.charCodeAt(0))), (n += 6);
      }
      let d = (r >>> (n - 8)) & 255;
      return (n -= 8), d;
    };
    let c = function (d) {
      if (65 <= d && d <= 90) return d - 65;
      else if (97 <= d && d <= 122) return d - 97 + 26;
      else if (48 <= d && d <= 57) return d - 48 + 52;
      else if (d == 43) return 62;
      else if (d == 47) return 63;
      else throw "c:" + d;
    };
    return v;
  },
  Qo = function (p, a) {
    let o = p,
      r = a,
      n = Array(p * a),
      v = {};
    (v.setPixel = function (l, f, t) {
      n[f * o + l] = t;
    }),
      (v.write = function (l) {
        l.writeString("GIF87a"),
          l.writeShort(o),
          l.writeShort(r),
          l.writeByte(128),
          l.writeByte(0),
          l.writeByte(0),
          l.writeByte(0),
          l.writeByte(0),
          l.writeByte(0),
          l.writeByte(255),
          l.writeByte(255),
          l.writeByte(255),
          l.writeString(","),
          l.writeShort(0),
          l.writeShort(0),
          l.writeShort(o),
          l.writeShort(r),
          l.writeByte(0);
        let f = 2,
          t = d(f);
        l.writeByte(f);
        let g = 0;
        while (t.length - g > 255)
          l.writeByte(255), l.writeBytes(t, g, 255), (g += 255);
        l.writeByte(t.length - g),
          l.writeBytes(t, g, t.length - g),
          l.writeByte(0),
          l.writeString(";");
      });
    let c = function (l) {
        let f = l,
          t = 0,
          g = 0,
          m = {};
        return (
          (m.write = function (b, w) {
            if (b >>> w != 0) throw "length over";
            while (t + w >= 8)
              f.writeByte(255 & ((b << t) | g)),
                (w -= 8 - t),
                (b >>>= 8 - t),
                (g = 0),
                (t = 0);
            (g = (b << t) | g), (t = t + w);
          }),
          (m.flush = function () {
            if (t > 0) f.writeByte(g);
          }),
          m
        );
      },
      d = function (l) {
        let f = 1 << l,
          t = (1 << l) + 1,
          g = l + 1,
          m = h();
        for (let k = 0; k < f; k += 1) m.add(String.fromCharCode(k));
        m.add(String.fromCharCode(f)), m.add(String.fromCharCode(t));
        let b = mr(),
          w = c(b);
        w.write(f, g);
        let J = 0,
          e = String.fromCharCode(n[J]);
        J += 1;
        while (J < n.length) {
          let k = String.fromCharCode(n[J]);
          if (((J += 1), m.contains(e + k))) e = e + k;
          else {
            if ((w.write(m.indexOf(e), g), m.size() < 4095)) {
              if (m.size() == 1 << g) g += 1;
              m.add(e + k);
            }
            e = k;
          }
        }
        return (
          w.write(m.indexOf(e), g), w.write(t, g), w.flush(), b.toByteArray()
        );
      },
      h = function () {
        let l = {},
          f = 0,
          t = {};
        return (
          (t.add = function (g) {
            if (t.contains(g)) throw "dup key:" + g;
            (l[g] = f), (f += 1);
          }),
          (t.size = function () {
            return f;
          }),
          (t.indexOf = function (g) {
            return l[g];
          }),
          (t.contains = function (g) {
            return typeof l[g] < "u";
          }),
          t
        );
      };
    return v;
  },
  Ho = function (p, a, o) {
    let r = Qo(p, a);
    for (let d = 0; d < a; d += 1)
      for (let h = 0; h < p; h += 1) r.setPixel(h, d, o(h, d));
    let n = mr();
    r.write(n);
    let v = yo(),
      c = n.toByteArray();
    for (let d = 0; d < c.length; d += 1) v.writeByte(c[d]);
    return v.flush(), "data:image/gif;base64," + v;
  },
  tr = _i,
  ad = _i.stringToBytes;
var op = ["WHITE", "LIGHT", "MEDIUM", "DARK", "BLACK"],
  Po = [
    "None",
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
function zp() {
  return B("/api/masters", [], { live: !1 });
}
function Wp({ user: p }) {
  return p.role !== "planner"
    ? i(
        "div",
        {
          class: "mb12",
          children: i(
            V,
            {
              kind: "info",
              children: "Read only - only the planner can change this.",
            },
            void 0,
            !1,
            void 0,
            this,
          ),
        },
        void 0,
        !1,
        void 0,
        this,
      )
    : null;
}
function kr({ user: p, route }) {
  const machine=route.q.get("q")||"";
  let a = u(),
    o = vi(),
    { data: r, reload: n, error: readError } = zp(),
    [v, c] = Z(null),
    [d, h] = Z(!1),
    [l, f] = Z({ mc: "", from: "", to: "", why: "Maintenance" }),
    [overflow, setOverflow] = Z(null);
  if (
    (s(() => {
      if (r && !d) c(r.machines.map((z) => ({ ...z })));
    }, [r]),s(()=>{
      if(!v||!machine)return;
      const row=[...(plannerRoot?.querySelectorAll('tr')||[])].find(row=>[...row.querySelectorAll('input')].some(input=>input.value.toUpperCase()===machine.toUpperCase()) || row.cells?.[0]?.textContent.trim().toUpperCase()===machine.toUpperCase());
      if(row){row.scrollIntoView({block:'nearest'});row.classList.add('search-machine-match');return ()=>row.classList.remove('search-machine-match');}
    },[v,machine]),
    !r || !v)
  )
    return i(T, { read: { error: readError, reload: n } }, void 0, !1, void 0, this);
  let t = p.role === "planner",
    g = (z, y, A) => {
      c((Y) => Y.map((W, G) => (G === z ? { ...W, [y]: A } : W))), h(!0);
    },
    m = (z) =>
      z.act === "Y" && Number(z.cap) > 0 && Number(z.bat) > 0
        ? Math.max(0, Number(z.bat) - Number(z.res || 0))
        : 0,
    b = v.reduce((z, y) => z + m(y), 0),
    w = v.reduce((z, y) => z + m(y) * Number(y.cap || 0), 0),
    J = async () => {
      let z = await L("/api/masters/machines", { machines: v });
      if (z.ok) { a(z.replanned ? "Machines saved - plan refreshed" : "Machines saved", "ok"); h(!1); n(); C(); }
      else a(z.error, "err");
    },
    e = async () => {
      let z = await L("/api/masters/down", {
        mc: l.mc,
        from: li(l.from),
        to: li(l.to || l.from),
        why: l.why,
      });
      if (z.ok)
        a("Down day saved - plan refreshed", "ok"),
          f({ mc: "", from: "", to: "", why: "Maintenance" });
      else a(z.error, "err");
      n(), C();
    },
    k = async (z) => {
      if (
        !(await o({
          title: "Remove this down period?",
          text: `${z.mc} ${I(z.from_d, "dd-mmm")} to ${I(z.to_d, "dd-mmm")}`,
          yes: "Remove",
          danger: !0,
        }))
      )
        return;
      const gone = await L("/api/masters/down", { delete: z.id });
      if (!gone.ok) return a(gone.error, "err");
      n(), C();
    },
    $ = overflow ?? !!r.settings.dedOverflow;
  return i(
    "div",
    {
      class: "col gap16",
      children: [
        i(Wp, { user: p }, void 0, !1, void 0, this),
        i(
          "div",
          {
            class: "card",
            children: [
              i(
                "div",
                {
                  class: "hd",
                  children: [
                    i(
                      "div",
                      {
                        class: "grow",
                        children: [
                          i(
                            "h3",
                            { children: "Dyeing machines" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              class: "small muted",
                              children:
                                "Plannable batches = batches per day - reserved. Their total is the number of lots planned per day.",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      "span",
                      {
                        class: "small ink2",
                        children: [
                          i("b", { children: b }, void 0, !1, void 0, this),
                          " lots/day - ",
                          i("b", { children: P(w) }, void 0, !1, void 0, this),
                          " kg/day",
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "bd",
                  children: [
                    i(
                      "div",
                      {
                        class: "tablewrap",
                        children: i(
                          "table",
                          {
                            class: "t pin-2",
                            children: [
                              i(
                                "thead",
                                {
                                  children: i(
                                    "tr",
                                    {
                                      children: [
                                        i(
                                          "th",
                                          { children: "#" },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "th",
                                          { children: "M/C no." },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "th",
                                          { children: "Type" },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "th",
                                          {
                                            class: "n",
                                            children: "Capacity kg",
                                          },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i("th",{class:"n",title:"The most the machine can hold. Only for an existing whole lot, or a fabric with its own rule. Blank = the capacity.",children:"Maximum kg"}),
                                        i(
                                          "th",
                                          {
                                            class: "n",
                                            children: "Batches/day",
                                          },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "th",
                                          { class: "n", children: "Reserved" },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "th",
                                          { children: "Active" },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "th",
                                          { children: "Dedicated colour" },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "th",
                                          { children: "Remarks" },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "th",
                                          { class: "n", children: "Plannable" },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i("th", {}, void 0, !1, void 0, this),
                                      ],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                              i(
                                "tbody",
                                {
                                  children: v.map((z, y) =>
                                    i(
                                      "tr",
                                      {
                                        children: [
                                          i(
                                            "td",
                                            { class: "muted", children: y + 1 },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "td",
                                            {
                                              children: i(
                                                "input",
                                                {
                                                  class: "input",
                                                  style: { width: "86px" },
                                                  value: z.mc,
                                                  disabled: !t,
                                                  onInput: (A) =>
                                                    g(y, "mc", A.target.value),
                                                },
                                                void 0,
                                                !1,
                                                void 0,
                                                this,
                                              ),
                                            },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "td",
                                            {
                                              children: i(
                                                "input",
                                                {
                                                  class: "input",
                                                  style: { width: "120px" },
                                                  value: z.type,
                                                  disabled: !t,
                                                  onInput: (A) =>
                                                    g(
                                                      y,
                                                      "type",
                                                      A.target.value,
                                                    ),
                                                },
                                                void 0,
                                                !1,
                                                void 0,
                                                this,
                                              ),
                                            },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "td",
                                            {
                                              class: "n",
                                              children: i(
                                                "input",
                                                {
                                                  class: "input right",
                                                  style: { width: "80px" },
                                                  inputMode: "decimal",
                                                  value: z.cap,
                                                  disabled: !t,
                                                  onInput: (A) =>
                                                    g(y, "cap", A.target.value),
                                                },
                                                void 0,
                                                !1,
                                                void 0,
                                                this,
                                              ),
                                            },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          i("td",{class:"n",children:i("input",{class:"input right",style:{width:"80px"},inputMode:"decimal","aria-label":"Maximum kg of "+z.mc,value:z.maxcap??"",placeholder:String(z.cap??""),disabled:!t,onInput:A=>g(y,"maxcap",A.target.value)})}),
                                          i(
                                            "td",
                                            {
                                              class: "n",
                                              children: i(
                                                "input",
                                                {
                                                  class: "input right",
                                                  style: { width: "64px" },
                                                  inputMode: "numeric",
                                                  value: z.bat,
                                                  disabled: !t,
                                                  onInput: (A) =>
                                                    g(y, "bat", A.target.value),
                                                },
                                                void 0,
                                                !1,
                                                void 0,
                                                this,
                                              ),
                                            },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "td",
                                            {
                                              class: "n",
                                              children: i(
                                                "input",
                                                {
                                                  class: "input right",
                                                  style: { width: "64px" },
                                                  inputMode: "numeric",
                                                  value: z.res,
                                                  disabled: !t,
                                                  onInput: (A) =>
                                                    g(y, "res", A.target.value),
                                                },
                                                void 0,
                                                !1,
                                                void 0,
                                                this,
                                              ),
                                            },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "td",
                                            {
                                              children: i(
                                                "select",
                                                {
                                                  class: "input",
                                                  value: z.act,
                                                  disabled: !t,
                                                  onChange: (A) =>
                                                    g(y, "act", A.target.value),
                                                  children: [
                                                    i(
                                                      "option",
                                                      {
                                                        value: "Y",
                                                        children: "Yes",
                                                      },
                                                      void 0,
                                                      !1,
                                                      void 0,
                                                      this,
                                                    ),
                                                    i(
                                                      "option",
                                                      {
                                                        value: "N",
                                                        children: "No",
                                                      },
                                                      void 0,
                                                      !1,
                                                      void 0,
                                                      this,
                                                    ),
                                                  ],
                                                },
                                                void 0,
                                                !0,
                                                void 0,
                                                this,
                                              ),
                                            },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "td",
                                            {
                                              children: i(
                                                "input",
                                                {
                                                  class: "input",
                                                  style: { width: "120px" },
                                                  value: z.ded,
                                                  disabled: !t,
                                                  placeholder: "any colour",
                                                  onInput: (A) =>
                                                    g(
                                                      y,
                                                      "ded",
                                                      A.target.value.toUpperCase(),
                                                    ),
                                                },
                                                void 0,
                                                !1,
                                                void 0,
                                                this,
                                              ),
                                            },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "td",
                                            {
                                              children: i(
                                                "input",
                                                {
                                                  class: "input",
                                                  style: { width: "160px" },
                                                  value: z.rem,
                                                  disabled: !t,
                                                  onInput: (A) =>
                                                    g(y, "rem", A.target.value),
                                                },
                                                void 0,
                                                !1,
                                                void 0,
                                                this,
                                              ),
                                            },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "td",
                                            { class: "n", children: m(z) },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          i(
                                            "td",
                                            {
                                              children:
                                                t &&
                                                i(
                                                  U,
                                                  {
                                                    size: "sm",
                                                    kind: "ghost",
                                                    icon: "trash",
                                                    title: "Remove",
                                                    onClick: () => {
                                                      c(
                                                        v.filter(
                                                          (A, Y) => Y !== y,
                                                        ),
                                                      ),
                                                        h(!0);
                                                    },
                                                  },
                                                  void 0,
                                                  !1,
                                                  void 0,
                                                  this,
                                                ),
                                            },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                        ],
                                      },
                                      void 0,
                                      !0,
                                      void 0,
                                      this,
                                    ),
                                  ),
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            ],
                          },
                          void 0,
                          !0,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    t &&
                      i(
                        "div",
                        {
                          class: "row mt12",
                          children: [
                            i(
                              U,
                              {
                                icon: "plus",
                                onClick: () => {
                                  c([
                                    ...v,
                                    {
                                      mc: "J-" + (v.length + 1),
                                      type: "Soft Flow",
                                      cap: 250,
                                      bat: 5,
                                      res: 0,
                                      act: "Y",
                                      ded: "",
                                      rem: "",
                                    },
                                  ]),
                                    h(!0);
                                },
                                children: "Add machine",
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              "div",
                              { class: "grow" },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            d &&
                              i(
                                "span",
                                { class: "small muted", children: "Not saved" },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            t && r.settings?.verifiedAutoMax!==true && (()=>{
                              const share=Number(r.settings?.autoMaxLoad)||1.1, empty=v.filter(z=>z.act==="Y"&&Number(z.cap)>0&&!(Number(z.maxcap)>0));
                              return empty.length>0 && i(U,{title:`Fills the empty Maximum kg of ${empty.length} active machine(s) with capacity x ${Math.round(share*100)}% (Settings). Check the values, then press Save machines.`,
                                onClick:()=>{c(rows=>rows.map(z=>z.act==="Y"&&Number(z.cap)>0&&!(Number(z.maxcap)>0)?{...z,maxcap:String(Math.floor(Number(z.cap)*share*10+1e-6)/10)}:z));h(!0);},
                                children:`Fill ${empty.length} empty maximum${empty.length===1?"":"s"} at ${Math.round(share*100)}%`});
                            })(),
                            i(
                              U,
                              {
                                kind: "primary",
                                onClick: J,
                                disabled: !d,
                                children: "Save machines",
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                    i(
                      "div",
                      {
                        class: "small muted mt12",
                        children:
                          "Dedicated colour: a shade group (WHITE, LIGHT, MEDIUM, DARK, BLACK) or a word of the colour name (e.g. NAVY). Several: BLACK, NAVY. Blank = any colour.",
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      "label",
                      {
                        class: "check mt12",
                        children: [
                          i(
                            "input",
                            {
                              type: "checkbox",
                              checked: $,
                              disabled: !t || overflow !== null,
                              onChange: async (z) => {
                                const next = z.target.checked;
                                setOverflow(next);
                                const saved = await L("/api/masters/settings", { settings: { dedOverflow: next } });
                                if (saved.ok) { a("Saved - plan refreshed", "ok"); await n(); C(); }
                                else a(saved.error, "err");
                                setOverflow(null);
                              },
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          "When the dedicated machines are full, those colours may also use the general machines",
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(Ro, { planner: t, totB: b }, void 0, !1, void 0, this),
        i(
          "div",
          {
            class: "card",
            children: [
              i(
                "div",
                {
                  class: "hd",
                  children: [
                    i(
                      "h3",
                      { children: "Machine down days" },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      "span",
                      {
                        class: "small muted",
                        children: "the machine takes no lot on these days",
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "bd",
                  children: [
                    t &&
                      i(
                        "div",
                        {
                          class: "row wrap gap8 mb12",
                          children: [
                            i(
                              "select",
                              {
                                class: "input",
                                value: l.mc,
                                onChange: (z) =>
                                  f({ ...l, mc: z.target.value }),
                                children: [
                                  i(
                                    "option",
                                    { value: "", children: "Machine..." },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                  v.map((z) =>
                                    i(
                                      "option",
                                      { value: z.mc, children: z.mc },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                  ),
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                            i(
                              "input",
                              {
                                class: "input",
                                type: "date",
                                max: l.to || undefined,
                                value: l.from,
                                onInput: (z) =>
                                  f({ ...l, from: z.target.value }),
                                title: "From",
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              "input",
                              {
                                class: "input",
                                type: "date",
                                min: l.from || undefined,
                                value: l.to,
                                onInput: (z) => f({ ...l, to: z.target.value }),
                                title: "To (optional)",
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              "input",
                              {
                                class: "input",
                                style: { width: "200px" },
                                value: l.why,
                                onInput: (z) =>
                                  f({ ...l, why: z.target.value }),
                                placeholder: "Reason",
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              U,
                              {
                                kind: "primary",
                                onClick: e,
                                disabled: !l.mc || !l.from,
                                children: "Add down day",
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                    i(
                      j,
                      {
                        max: !1,
                        rows: r.down,
                        keyOf: (z) => z.id,
                        empty: i(
                          "div",
                          {
                            class: "muted small",
                            children: "No machine down.",
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                        cols: [
                          {
                            h: "Machine",
                            r: (z) =>
                              i(
                                "b",
                                { children: z.mc },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                          },
                          { h: "From", r: (z) => I(z.from_d, "ddd dd-mmm-yy") },
                          { h: "To", r: (z) => I(z.to_d, "ddd dd-mmm-yy") },
                          { h: "Reason", r: (z) => z.why },
                          {
                            h: "Added by",
                            r: (z) =>
                              i(
                                "span",
                                {
                                  class: "small muted",
                                  children: [z.by, " ", z.at ? gi(z.at) : ""],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                          },
                          {
                            h: "",
                            r: (z) =>
                              t &&
                              i(
                                U,
                                {
                                  size: "sm",
                                  kind: "ghost",
                                  icon: "trash",
                                  onClick: () => k(z),
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                          },
                        ],
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function Ro({ planner: p, totB: a }) {
  let o = u(), r = vi(),
    { data: n, reload: v, error: readError } = B("/api/daylots"),
    [h, l] = Z({ day: "", lots: "", note: "" });
  if (!n) return i(T, { read: { error: readError, reload: v } });
  let t = async () => {
      let m = await L("/api/daylots/set", {
        day: li(h.day),
        lots: h.lots,
        note: h.note,
      });
      if (m.ok)
        o(
          `${I(li(h.day), "ddd dd-mmm")}: ${h.lots} lots - plan refreshed`,
          "ok",
        ),
          l({ day: "", lots: "", note: "" });
      else o(m.error, "err");
      v(), C();
    },
    g = async (m) => {
      if (
        !(await r({
          title: "Use the normal limit for this date?",
          text: `${I(m.day, "ddd dd-mmm-yy")}: ${m.lots} lots`,
          yes: "Remove",
        }))
      )
        return;
      const saved = await L("/api/daylots/set", { day: m.day, lots: "" });
      if (!saved.ok) return a(saved.error, "err");
      v(), C();
    };
  return i(
    "div",
    {
      class: "card",
      children: [
        i(
          "div",
          {
            class: "hd",
            children: i(
              "div",
              {
                class: "grow",
                children: [
                  i(
                    "h3",
                    { children: "Lots per day" },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                  i(
                    "div",
                    {
                      class: "small muted",
                      children:
                        "The plan puts at most this many lots on a day - the most urgent first, light to dark. The rest moves to the next day. 0 = fill every free batch.",
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "bd col gap12",
            children: [
              i("p",{class:"small",children:`${n.dayLots>0?`Normal limit: ${n.dayLots} lots per day.`:"Normal limit: every free machine batch."} Active machines have ${a} batches per day before shifts and stoppages.`}),
              i(
                "div",
                {
                  class: "bold small mt8",
                  children:
                    "Dated lot limits",
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              p &&
                i(
                  "div",
                  {
                    class: "row wrap gap8",
                    children: [
                      i(
                        "input",
                        {
                          class: "input",
                          type: "date",
                          value: h.day,
                          onInput: (m) => l({ ...h, day: m.target.value }),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      i(
                        "input",
                        {
                          class: "input right",
                          style: { width: "90px" },
                          inputMode: "numeric",
                          placeholder: "Lots",
                          value: h.lots,
                          onInput: (m) =>
                            l({
                              ...h,
                              lots: m.target.value.replace(/\D/g, ""),
                            }),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      i(
                        "input",
                        {
                          class: "input",
                          style: { width: "220px" },
                          placeholder: "Why (optional)",
                          value: h.note,
                          onInput: (m) => l({ ...h, note: m.target.value }),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      i(
                        U,
                        {
                          kind: "primary",
                          onClick: t,
                          disabled: !h.day || h.lots === "",
                          children: "Add",
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
              i(
                j,
                {
                  max: !1,
                  rows: n.rows,
                  keyOf: (m) => m.day,
                  empty: i(
                    "div",
                    {
                      class: "muted small",
                      children: "Every day uses the normal number.",
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                  cols: [
                    {
                      h: "Day",
                      r: (m) =>
                        i(
                          "b",
                          {
                            class: "nowrap",
                            children: I(m.day, "ddd dd-mmm-yy"),
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                    },
                    {
                      h: "Lots",
                      n: !0,
                      r: (m) => (m.lots === 0 ? "none" : m.lots),
                    },
                    { h: "Why", r: (m) => m.note },
                    {
                      h: "By",
                      r: (m) =>
                        i(
                          "span",
                          { class: "small muted", children: m.by },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                    },
                    {
                      h: "",
                      r: (m) =>
                        p &&
                        i(
                          U,
                          {
                            size: "sm",
                            kind: "ghost",
                            icon: "trash",
                            onClick: () => g(m),
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                    },
                  ],
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function $r({ user: p }) {
  let a = u(),
    { data: o, reload: r, error: readError } = zp(),
    n = B("/api/plan/colours"),
    [v, c] = Z(""),
    [d, h] = Z({ colour: "", shade: "MEDIUM" }),
    [l, f] = Z(null),
    [t, g] = Z(!1);
  const savedWords = Ki("");
  if ((s(() => {
    if (!o) return;
    // Colour edits also refresh this page: keep keywords that are still being typed.
    f((old) => old && JSON.stringify(old) !== savedWords.current ? old : o.keywords.map((e) => ({ ...e })));
    if (!l || JSON.stringify(l) === savedWords.current) savedWords.current = JSON.stringify(o.keywords);
  }, [o]), !o))
    return i(T, { read: { error: readError, reload: r } }, void 0, !1, void 0, this);
  let m = (p.role === "planner" || p.canMaintainColours),
    b = async (e) => {
      const result = await L("/api/masters/colours", { upsert: e });
      if (!result.ok) { a(result.error || "Could not save colour.", "warn"); return false; }
      a(result.planError ? "Colour saved; re-plan required: " + result.planError : "Colour master updated", result.planError ? "warn" : "ok");
      r(); C(); return true;
    },
    w = async (e) => {
      const gone = await L("/api/masters/colours", { delete: [e] });
      if (!gone.ok) return a(gone.error, "err");
      r(), C();
    },
    J = o.colours.filter(
      (e) => !v || e.colour.toUpperCase().includes(v.toUpperCase()),
    );
  return i(
    "div",
    {
      class: "col gap16",
      children: [
        i(Wp, { user: p }, void 0, !1, void 0, this),
        i(
          "div",
          {
            class: "card",
            children: [
              i(
                "div",
                {
                  class: "hd",
                  children: i(
                    "div",
                    {
                      class: "grow",
                      children: [
                        i(
                          "h3",
                          { children: "Colours of the plan not in the master" },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                        i(
                          "div",
                          {
                            class: "small muted",
                            children:
                              "Their shade group comes from a colour code or a keyword. Check them once - pick the right shade and it is remembered.",
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      ],
                    },
                    void 0,
                    !0,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "bd",
                  children: !n.data
                    ? i(T, { read: n }, void 0, !1, void 0, this)
                    : n.data.rows.length === 0
                      ? i(
                          "div",
                          {
                            class: "muted",
                            children: "Every colour is in the master.",
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        )
                      : i(
                          j,
                          {
                            rows: n.data.rows,
                            keyOf: (e) => e.colour,
                            cols: [
                              {
                                h: "Colour (as in the ERP)",
                                r: (e) =>
                                  i(
                                    "b",
                                    { children: e.colour },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                              },
                              { h: "Lines", n: !0, r: (e) => e.lines },
                              { h: "Check", r: (e) => e.check ? i("span", { class: "small", role: "note", style: { color: "var(--warn-text)" }, children: e.check }, void 0, !1, void 0, this) : "" },
                              { h: "Kg", n: !0, r: (e) => R(e.kg) },
                              {
                                h: "Shade now",
                                r: (e) =>
                                  i(
                                    "div",
                                    {
                                      class: "row gap4",
                                      children: [
                                        i(
                                          ri,
                                          { name: e.shade },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "span",
                                          {
                                            class: "small muted",
                                            children: e.src,
                                          },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                      ],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                              },
                              {
                                h: "Save to master as",
                                r: (e) =>
                                  m &&
                                  i(
                                    "div",
                                    {
                                      class: "row gap4",
                                      children: op.map((k, $) =>
                                        i(
                                          "button",
                                          {
                                            type: "button",
                                            class: `shade s${$ + 1}`,
                                            style: {
                                              cursor: "pointer",
                                              height: "26px",
                                              padding: "0 8px",
                                            },
                                            onClick: () =>
                                              b([
                                                { colour: e.colour, shade: k },
                                              ]),
                                            children: k,
                                          },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                      ),
                                    },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                              },
                            ],
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "card",
            children: [
              i(
                "div",
                {
                  class: "hd",
                  children: [
                    i(
                      "h3",
                      { class: "grow", children: "Colour master" },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      "span",
                      {
                        class: "small muted",
                        children: [o.colours.length, " colours"],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      "input",
                      {
                        class: "input",
                        style: { width: "200px" },
                        placeholder: "Find colour",
                        value: v,
                        onInput: (e) => c(e.target.value),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "bd",
                  children: [
                    m && i("a",{class:"btn outline mb12",href:"/imports/colours",children:"Import colours"}),
                    m &&
                      i(
                        "div",
                        {
                          class: "row wrap gap8 mb12",
                          children: [
                            i(
                              "input",
                              {
                                class: "input",
                                style: { width: "260px" },
                                placeholder:
                                  "Colour name exactly as in the ERP",
                                value: d.colour,
                                onInput: (e) =>
                                  h({ ...d, colour: e.target.value }),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              "select",
                              {
                                class: "input",
                                value: d.shade,
                                onChange: (e) =>
                                  h({ ...d, shade: e.target.value }),
                                children: op.map((e) =>
                                  i(
                                    "option",
                                    { value: e, children: e },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                ),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              U,
                              {
                                kind: "primary",
                                icon: "plus",
                                disabled: !d.colour.trim(),
                                onClick: async () => {
                                  if (await b([d])) h({ colour: "", shade: d.shade });
                                },
                                children: "Add",
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                    i(
                      j,
                      {
                        rows: J,
                        keyOf: (e) => e.pos,
                        cols: [
                          { h: "Colour", r: (e) => e.colour },
                          {
                            h: "Shade group",
                            r: (e) =>
                              m
                                ? i(
                                    "select",
                                    {
                                      class: "input",
                                      value: e.shade,
                                      onChange: (k) =>
                                        b([
                                          {
                                            colour: e.colour,
                                            shade: k.target.value,
                                          },
                                        ]),
                                      children: op.map((k) =>
                                        i(
                                          "option",
                                          { value: k, children: k },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                      ),
                                    },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  )
                                : i(
                                    ri,
                                    { name: e.shade },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                          },
                          {
                            h: "",
                            r: (e) =>
                              m &&
                              i(
                                U,
                                {
                                  size: "sm",
                                  kind: "ghost",
                                  icon: "trash",
                                  onClick: () => w(e.pos),
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                          },
                        ],
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "card",
            children: [
              i(
                "div",
                {
                  class: "hd",
                  children: [
                    i(
                      "h3",
                      {
                        class: "grow",
                        children:
                          "Keywords (when a colour is not in the master)",
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      U,
                      {
                        size: "sm",
                        onClick: () => g(!t),
                        children: t ? "Hide" : "Show",
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              t &&
                l &&
                i(
                  "div",
                  {
                    class: "bd",
                    children: [
                      i(
                        "div",
                        {
                          class: "small muted mb12",
                          children:
                            "A word found in the colour name gives the shade group. Later rows win when several words match. BLACK always wins.",
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      i(
                        "div",
                        {
                          class: "grid gauto",
                          children: l.map((e, k) =>
                            i(
                              "div",
                              {
                                class: "row gap4",
                                children: [
                                  i(
                                    "input",
                                    {
                                      class: "input grow",
                                      value: e.word,
                                      disabled: !m,
                                      onInput: ($) =>
                                        f(
                                          l.map((z, y) =>
                                            y === k
                                              ? {
                                                  ...z,
                                                  word: $.target.value.toUpperCase(),
                                                }
                                              : z,
                                          ),
                                        ),
                                    },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                  i(
                                    "select",
                                    {
                                      class: "input",
                                      value: e.shade,
                                      disabled: !m,
                                      onChange: ($) =>
                                        f(
                                          l.map((z, y) =>
                                            y === k
                                              ? { ...z, shade: $.target.value }
                                              : z,
                                          ),
                                        ),
                                      children: op.map(($) =>
                                        i(
                                          "option",
                                          { value: $, children: $ },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                      ),
                                    },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                          ),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      m &&
                        i(
                          "div",
                          {
                            class: "row mt12",
                            children: [
                              i(
                                U,
                                {
                                  icon: "plus",
                                  onClick: () =>
                                    f([...l, { word: "", shade: "MEDIUM" }]),
                                  children: "Add keyword",
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                              i(
                                "div",
                                { class: "grow" },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                              i(
                                U,
                                {
                                  kind: "primary",
                                  onClick: async () => {
                                    const saved = await L("/api/masters/colours", { keywords: l });
                                    if (!saved.ok) return a(saved.error, "err");
                                    savedWords.current = JSON.stringify(l);
                                    a("Keywords saved - plan refreshed", "ok");
                                    r();
                                    C();
                                  },
                                  children: "Save keywords",
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            ],
                          },
                          void 0,
                          !0,
                          void 0,
                          this,
                        ),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function jp({
  items: p,
  onChange: a,
  placeholder: o,
  disabled: r,
  upper: n = !0,
}) {
  let [v, c] = Z("");
  return i(
    "div",
    {
      class: "row wrap gap8",
      children: [
        p.map((d, h) =>
          i(
            "span",
            {
              class: "chip",
              children: [
                d,
                !r &&
                  i(
                    "span",
                    {
                      style: { cursor: "pointer" },
                      onClick: () => a(p.filter((l, f) => f !== h)),
                      children: i(
                        F,
                        { n: "x", size: 14 },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
        ),
        !r &&
          i(
            X,
            {
              children: [
                i(
                  "input",
                  {
                    class: "input",
                    style: { width: "170px" },
                    placeholder: o,
                    value: v,
                    onInput: (d) =>
                      c(n ? d.target.value.toUpperCase() : d.target.value),
                    onKeyDown: (d) => {
                      if (d.key === "Enter" && v.trim())
                        a([...p, v.trim()]), c("");
                    },
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
                i(
                  U,
                  {
                    size: "sm",
                    icon: "plus",
                    onClick: () => {
                      if (v.trim()) a([...p, v.trim()]), c("");
                    },
                    children: "Add",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function Jr(props) {
  if(nathSession&&props.user.role==="planner"){
    if(props.route?.args?.[0]==="erp")return i(NathPage,{user:props.user,settingsOnly:true});
    return i("div",{class:"col gap12",children:[i("div",{class:"row wrap gap8",children:i("a",{class:"btn outline",href:"#/settings/erp",children:"ERP planning setup"})}),i(MachineSettingsPage,props)]});
  }
  return i(MachineSettingsPage,props);
}
function MachineSettingsPage({ user: p }) {
  let a = u(),
    { data: o, reload: r, error: readError } = zp(),
    [n, v] = Z(null),
    [c, d] = Z(!1);
  if (
    (s(() => {
      if (o && !c) v(JSON.parse(JSON.stringify(o.settings)));
    }, [o]),
    !o || !n)
  )
    return i(T, { read: { error: readError, reload: r } }, void 0, !1, void 0, this);
  let h = p.role !== "planner",
    l = (w, J) => {
      if (Number.isNaN(J)) return; // a letter in a number field
      v({ ...n, [w]: J }), d(!0);
    },
    f = async () => {
      const settings = Object.fromEntries(Object.entries(n).map(([key, value]) =>
        [key, typeof value === "string" && typeof o.settings[key] === "number" && value !== "" ? Number(value) : value]));
      let w = await L("/api/masters/settings", { settings });
      if (!w.ok) return a(w.error, "err", 8000);
      a("Settings saved - plan refreshed", "ok");
      d(!1), r(), C();
    },
    t = () => {
      v(JSON.parse(JSON.stringify({ ...o.defaults, holidays: n.holidays }))),
        d(!0);
    },
    g = o.mapping || [],
    m = o.jcMapping || [],
    // "12." and "12.0" stay as typed, so 12.5 and 12.05 can be entered.
    b = (w) => (w === "" || /^\d*\.(\d*0)?$/.test(w) ? w : Number(w));
  return i(
    "div",
    {
      class: "col gap16",
      style: { maxWidth: "1100px" },
      children: [
        i(Wp, { user: p }, void 0, !1, void 0, this),
        !h &&
          i(
            "div",
            {
              class: "selbar",
              style: {
                position: "sticky",
                top: "70px",
                bottom: "auto",
                margin: "0 0 0 auto",
                display: c ? "flex" : "none",
              },
              children: [
                i(
                  "span",
                  { children: "Unsaved changes" },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
                i(
                  U,
                  {
                    size: "sm",
                    kind: "ghost",
                    onClick: () => {
                      v(JSON.parse(JSON.stringify(o.settings))), d(!1);
                    },
                    children: "Undo",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
                i(
                  U,
                  {
                    size: "sm",
                    kind: "primary",
                    onClick: f,
                    children: "Save and re-plan",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
        i(
          Zi,
          {
            t: "A. Plan",
            children: [
              i(
                "div",
                {
                  class: "grid g3",
                  children: [
                    i(
                      N,
                      {
                        label: "Plan start (day 1)",
                        hint: "Tomorrow = automatic. Issued days are always skipped.",
                        children: i(
                          "div",
                          {
                            class: "row gap8",
                            children: [
                              i(
                                "select",
                                {
                                  class: "input",
                                  value: n.startMode,
                                  disabled: h,
                                  onChange: (w) =>
                                    l("startMode", w.target.value),
                                  children: [
                                    i(
                                      "option",
                                      { value: "auto", children: "Tomorrow" },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    i(
                                      "option",
                                      {
                                        value: "fixed",
                                        children: "Fixed date",
                                      },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                              n.startMode === "fixed" &&
                                i(
                                  "input",
                                  {
                                    class: "input",
                                    type: "date",
                                    disabled: h,
                                    value: n.startDate
                                      ? I(n.startDate, "iso")
                                      : "",
                                    onInput: (w) =>
                                      l("startDate", li(w.target.value)),
                                  },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                            ],
                          },
                          void 0,
                          !0,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      N,
                      {
                        label: "Weekly off day",
                        children: i(
                          "select",
                          {
                            class: "input",
                            disabled: h,
                            value: n.weeklyOff,
                            onChange: (w) => l("weeklyOff", w.target.value),
                            children: Po.map((w) =>
                              i(
                                "option",
                                { children: w },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            ),
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      N,
                      {
                        label: "Max lot size (kg)",
                        hint: "0 = the biggest machine the colour may use",
                        children: i(
                          "input",
                          {
                            class: "input",
                            inputMode: "decimal",
                            disabled: h,
                            value: n.maxLot,
                            onInput: (w) => l("maxLot", b(w.target.value)),
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      N,
                      {
                        label: "Min lot size (kg)",
                        hint: "Smaller quantities wait for more orders",
                        children: i(
                          "input",
                          {
                            class: "input",
                            inputMode: "decimal",
                            disabled: h,
                            value: n.minLot,
                            onInput: (w) => l("minLot", b(w.target.value)),
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      N,
                      {
                        label: "Min machine load %",
                        hint: "Target for every batch. A small lot with no matching club runs alone on J-1 to J-6",
                        children: i(
                          "input",
                          {
                            class: "input",
                            inputMode: "decimal",
                            disabled: h,
                            type:"number",min:60,max:100,value: Math.round(Math.max(n.minLoad||0,0.6) * 100),
                            onInput: (w) =>
                              l("minLoad", b(w.target.value) / 100),
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i("label",{class:"row gap8",children:[i("input",{type:"checkbox",checked:n.verifiedAutoMax===true,disabled:h,onChange:w=>l("verifiedAutoMax",w.target.checked)}),"The automatic maximum below is verified for every machine without an entered Machine Master maximum (no per-machine approval)"]}),
                    i("label",{class:"col gap4",children:["Max automatic machine load % (100 to 200). Used only when it saves a batch; a machine never goes past an entered Machine Master maximum load.",i("input",{type:"number",min:100,max:200,step:1,class:"input",style:{maxWidth:120},"aria-label":"Max automatic machine load %",value:Math.round((n.autoMaxLoad||1.1)*100),disabled:h,onInput:w=>l("autoMaxLoad",Math.min(200,Math.max(100,Number(w.target.value)||110))/100)})]}),
                    i("label",{class:"row gap8",children:[i("input",{type:"checkbox",checked:n.wholeLotAnyLoad===true,disabled:h,onChange:w=>l("wholeLotAnyLoad",w.target.checked)}),"Existing lot that reaches the load nowhere: use the smallest machine that takes it"]}),
                    i("label",{class:"row gap8",children:[i("input",{type:"checkbox",checked:n.mixedBath!==false,disabled:h,onChange:w=>l("mixedBath",w.target.checked)}),"Mixed bath: fill an existing physical lot's batch with whole fresh orders of the same club (fabric, colour, process and club rules). Each keeps its own lot, Job Cards and greige; Lot Making records the new lot."]}),
                    i("label",{class:"row gap8",children:[i("input",{type:"checkbox",checked:n.autoSplitFresh===true,disabled:h,onChange:w=>l("autoSplitFresh",w.target.checked)}),"Fresh order larger than every compatible machine: divide it into balanced batches automatically (otherwise approve under Oversized fresh requirements). Existing physical lots are never divided."]}),
                    i("label",{class:"col gap4",children:["Least load for a small lot that would miss its date, on an idle larger machine (%). 0 = always the normal load.",i("input",{type:"number",min:0,max:60,step:1,class:"input",style:{maxWidth:120},value:Math.round((n.lateLotLoad||0)*100),disabled:h,onInput:w=>l("lateLotLoad",Math.min(60,Math.max(0,Number(w.target.value)||0))/100)})]}),
                    ...[["allowDarkNavy","BLACK · Dark navy"],["allowLightGrey","WHITE · Light grey"],["allowCream","WHITE · Cream"]].map(([key,label])=>
                      i("label",{class:"row gap8",children:[i("input",{type:"checkbox",checked:n[key]!==false,disabled:h,onChange:w=>l(key,w.target.checked)}),label+" if free"]},key)),
                    i(
                      N,
                      {
                        label: "Default shade for unknown colours",
                        children: i(
                          "select",
                          {
                            class: "input",
                            disabled: h,
                            value: n.defaultShade,
                            onChange: (w) => l("defaultShade", w.target.value),
                            children: op.map((w) =>
                              i(
                                "option",
                                { children: w },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            ),
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      N,
                      {
                        label: "Default priority (1 top - 4 low)",
                        children: i(
                          "select",
                          {
                            class: "input",
                            disabled: h,
                            value: n.defaultPriority,
                            onChange: (w) =>
                              l("defaultPriority", Number(w.target.value)),
                            children: [1, 2, 3, 4].map((w) =>
                              i(
                                "option",
                                { children: w },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            ),
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(SchedulingPolicyControls,{settings:n,disabled:h,update:l}),
              i(PlanningPolicyControls,{settings:n,disabled:h,update:l}),
              i(EvidencePolicyControls,{settings:n,disabled:h,update:l,request:L}),
              i(MachineProfiles,{profiles:n.machineOperations,disabled:h,update:value=>l("machineOperations",value),machines:o.machines}),
              !h&&i(U2WeightEvidence,{request:L}),
              i(
                "label",
                {
                  class: "check",
                  children: [
                    i(
                      "input",
                      {
                        type: "checkbox",
                        disabled: h,
                        checked: n.skipClosed,
                        onChange: (w) => l("skipClosed", w.target.checked),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    "Skip lines closed from dyeing (ERP lot no. only (C))",
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          Zi,
          {
            t: "B. Fabric required date",
            d: "Fabric required by = customer delivery date - days of the ERP Grouping Level",
            children: [
              i(
                "div",
                {
                  class: "grid g4",
                  children: n.groupDays.map((w, J) =>
                    i(
                      "div",
                      {
                        class: "row gap4",
                        children: [
                          i(
                            "input",
                            {
                              class: "input",
                              style: { width: "70px" },
                              disabled: h,
                              value: w.level,
                              onInput: (e) =>
                                l(
                                  "groupDays",
                                  n.groupDays.map((k, $) =>
                                    $ === J
                                      ? {
                                          ...k,
                                          level: e.target.value.toUpperCase(),
                                        }
                                      : k,
                                  ),
                                ),
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "input",
                            {
                              class: "input",
                              style: { width: "70px" },
                              inputMode: "numeric",
                              disabled: h,
                              value: w.days,
                              onInput: (e) =>
                                l(
                                  "groupDays",
                                  n.groupDays.map((k, $) =>
                                    $ === J
                                      ? { ...k, days: b(e.target.value) }
                                      : k,
                                  ),
                                ),
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "span",
                            { class: "small muted", children: "days" },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          !h &&
                            i(
                              U,
                              {
                                size: "sm",
                                kind: "ghost",
                                icon: "x",
                                onClick: () =>
                                  l(
                                    "groupDays",
                                    n.groupDays.filter((e, k) => k !== J),
                                  ),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "row gap8",
                  children: [
                    !h &&
                      i(
                        U,
                        {
                          size: "sm",
                          icon: "plus",
                          onClick: () =>
                            l("groupDays", [
                              ...n.groupDays,
                              { level: "", days: 0 },
                            ]),
                          children: "Add level",
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    i(
                      "span",
                      {
                        class: "small ink2",
                        children: "Blank / any other level:",
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      "input",
                      {
                        class: "input",
                        style: { width: "70px" },
                        inputMode: "numeric",
                        disabled: h,
                        value: n.groupOther,
                        onInput: (w) => l("groupOther", b(w.target.value)),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      "span",
                      { class: "small muted", children: "days" },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          Zi,
          {
            t: "C. Clubbing",
            d: "Compatible fresh orders can share a batch; existing ERP lots retain their physical identity.",
            children: [
              i(
                "label",
                {
                  class: "check",
                  children: [
                    i(
                      "input",
                      {
                        type: "checkbox",
                        disabled: h,
                        checked: n.club,
                        onChange: (w) => l("club", w.target.checked),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    "Club lots (No = every order line gets its own lot)",
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i("a",{href:"#/rules",children:"Review brand clubbing policies"}),
              i(
                N,
                {
                  label: "Upper fabric words dyed per ARTICLE",
                  hint: "ENGINE = Engineered mesh / + Tricot: lots and all views use the ERP Article",
                  children: i(
                    jp,
                    {
                      items: n.articleFabrics,
                      disabled: h,
                      placeholder: "e.g. ENGINE",
                      onChange: (w) => l("articleFabrics", w),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          Zi,
          {
            t: "D. Holidays",
            d: "No dyeing planned on these dates",
            children: [
              i(
                "div",
                {
                  class: "grid gauto",
                  children: [...n.holidays]
                    .sort((w, J) => w.date - J.date)
                    .map((w) =>
                      i(
                        "div",
                        {
                          class: "row gap8",
                          children: [
                            i(
                              "b",
                              {
                                class: "nowrap",
                                children: I(w.date, "ddd dd-mmm-yy"),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              "span",
                              { class: "grow ellipsis", children: w.name },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            !h &&
                              i(
                                U,
                                {
                                  size: "sm",
                                  kind: "ghost",
                                  icon: "x",
                                  onClick: () =>
                                    l(
                                      "holidays",
                                      n.holidays.filter((J) => J !== w),
                                    ),
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                    ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              !h &&
                i(
                  No,
                  { onAdd: (w) => l("holidays", [...n.holidays, w]) },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          Zi,
          {
            t: "E. ERP pendency report columns",
            d: "Headings of the 'Customer Wise Order Pendency' report - change only if the ERP changes them",
            children: [
              i(
                "div",
                {
                  class: "grid g3",
                  children: i(
                    N,
                    {
                      label: "Heading row (as downloaded)",
                      hint: "The planner also finds it by itself in rows 1-30",
                      children: i(
                        "input",
                        {
                          class: "input",
                          inputMode: "numeric",
                          disabled: h,
                          value: n.hdrRow,
                          onInput: (w) => l("hdrRow", b(w.target.value)),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "tablewrap",
                  children: i(
                    "table",
                    {
                      class: "t",
                      children: [
                        i(
                          "thead",
                          {
                            children: i(
                              "tr",
                              {
                                children: [
                                  i(
                                    "th",
                                    { children: "Field" },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                  i(
                                    "th",
                                    { children: "ERP heading" },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                  i(
                                    "th",
                                    { children: "Required" },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                  i(
                                    "th",
                                    { children: "Last import" },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                        i(
                          "tbody",
                          {
                            children: n.erpMap.map((w, J) => {
                              let e = g.find((k) => k.key === w.key);
                              return i(
                                "tr",
                                {
                                  children: [
                                    i(
                                      "td",
                                      { children: e ? e.label : w.key },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    i(
                                      "td",
                                      {
                                        children: i(
                                          "input",
                                          {
                                            class: "input",
                                            style: { width: "280px" },
                                            disabled: h,
                                            value: w.head,
                                            onInput: (k) =>
                                              l(
                                                "erpMap",
                                                n.erpMap.map(($, z) =>
                                                  z === J
                                                    ? {
                                                        ...$,
                                                        head: k.target.value,
                                                      }
                                                    : $,
                                                ),
                                              ),
                                          },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                      },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    i(
                                      "td",
                                      {
                                        children: w.req
                                          ? "Required"
                                          : "Optional",
                                      },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    i(
                                      "td",
                                      {
                                        children: e
                                          ? e.col
                                            ? i(
                                                M,
                                                {
                                                  kind: "good",
                                                  children: [
                                                    "Found - col ",
                                                    e.col,
                                                  ],
                                                },
                                                void 0,
                                                !0,
                                                void 0,
                                                this,
                                              )
                                            : w.req
                                              ? i(
                                                  M,
                                                  {
                                                    kind: "crit",
                                                    children: "Missing",
                                                  },
                                                  void 0,
                                                  !1,
                                                  void 0,
                                                  this,
                                                )
                                              : i(
                                                  "span",
                                                  {
                                                    class: "muted small",
                                                    children: "not in report",
                                                  },
                                                  void 0,
                                                  !1,
                                                  void 0,
                                                  this,
                                                )
                                          : "",
                                      },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              );
                            }),
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      ],
                    },
                    void 0,
                    !0,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          Zi,
          {
            t: "F. Open Job Card Report columns",
            d: "Open lot = still to be dyed: its qty is added to the plan",
            children: i(
              "div",
              {
                class: "tablewrap",
                children: i(
                  "table",
                  {
                    class: "t",
                    children: [
                      i(
                        "thead",
                        {
                          children: i(
                            "tr",
                            {
                              children: [
                                i(
                                  "th",
                                  { children: "Field" },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "th",
                                  { children: "Report heading" },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "th",
                                  { children: "Last import" },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      i(
                        "tbody",
                        {
                          children: n.jcMap.map((w, J) => {
                            let e = m.find((k) => k.key === w.key);
                            return i(
                              "tr",
                              {
                                children: [
                                  i(
                                    "td",
                                    { children: w.key },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                  i(
                                    "td",
                                    {
                                      children: i(
                                        "input",
                                        {
                                          class: "input",
                                          style: { width: "240px" },
                                          disabled: h,
                                          value: w.head,
                                          onInput: (k) =>
                                            l(
                                              "jcMap",
                                              n.jcMap.map(($, z) =>
                                                z === J
                                                  ? {
                                                      ...$,
                                                      head: k.target.value,
                                                    }
                                                  : $,
                                              ),
                                            ),
                                        },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                    },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                  i(
                                    "td",
                                    {
                                      children: e
                                        ? e.col
                                          ? i(
                                              M,
                                              {
                                                kind: "good",
                                                children: [
                                                  "Found - col ",
                                                  e.col,
                                                ],
                                              },
                                              void 0,
                                              !0,
                                              void 0,
                                              this,
                                            )
                                          : i(
                                              "span",
                                              {
                                                class: "muted small",
                                                children: "not found",
                                              },
                                              void 0,
                                              !1,
                                              void 0,
                                              this,
                                            )
                                        : "",
                                    },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            );
                          }),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          Zi,
          {
            t: "G. Dyeing scope",
            d: "MTR: kg = metres x width x GSM / 1000 - SQM: kg = SQM x GSM / 1000 - KGS as is - PRS: default pairs per KG, or an exact verified article rule below",
            children: [
              i(N, { label: "Default pairs per KG for eligible PRS (owner policy: 10 pairs = 1 KG)", children: [
                i("input", { class: "input", type: "number", min: 1, max: 1000, step: "any", inputMode: "decimal", style: { maxWidth: "140px" },
                  value: n.prsDefaultPpk ?? 10, "aria-label": "Default pairs per KG for PRS",
                  onInput: (e) => l("prsDefaultPpk", e.currentTarget.value === "" ? "" : Number(e.currentTarget.value)) }),
                i("div", { class: "tiny muted", children: "A measured physical KG or a verified article rule below takes precedence. Saving a blank or invalid value is refused." }) ] }),
              ...[["kgExtraLam", "Extra weight of laminated fabric, metres (%)"], ["kgExtraFab", "Extra weight of other fabric, metres (%)"], ["kgExtraSqm", "Extra weight, square metres (%)"]].map(([key, label]) =>
                i(N, { label, children: i("input", { class: "input", type: "number", min: 0, max: 50, step: "any", disabled: h, style: { maxWidth: "140px" }, value: n[key] ?? 0,
                  onInput: (e) => l(key, e.currentTarget.value === "" ? "" : Number(e.currentTarget.value)) }) }, key)),
              i(
                N,
                {
                  label:
                    "PRS conversions for exact ERP fabric names or articles",
                  children: [
                    n.prsItems.map((w, J) =>
                      i(
                        "div",
                        {
                          class: "row wrap gap8",
                          children: [
                            i(
                              "input",
                              {
                                class: "input",
                                style: { width: "160px" },
                                disabled: h,
                                "aria-label": "Exact fabric name or article",
                                value: w.word,
                                onInput: (e) =>
                                  l(
                                    "prsItems",
                                    n.prsItems.map((k, $) =>
                                      $ === J
                                        ? {
                                            ...k,
                                            word: e.target.value.toUpperCase(),
                                          }
                                        : k,
                                    ),
                                  ),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              "input",
                              {
                                class: "input",
                                style: { width: "80px" },
                                inputMode: "decimal",
                                disabled: h,
                                "aria-label": "Pairs per KG",
                                value: w.ppk,
                                onInput: (e) =>
                                  l(
                                    "prsItems",
                                    n.prsItems.map((k, $) =>
                                      $ === J
                                        ? { ...k, ppk: b(e.target.value) }
                                        : k,
                                    ),
                                  ),
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i(
                              "span",
                              {
                                class: "small muted",
                                children: "pairs = 1 kg",
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                            i("input",{
                              class:"input",
                              disabled:h,
                              maxLength:300,
                              value:w.evidence||"",
                              placeholder:"Conversion master reference",
                              "aria-label":"Conversion master reference",
                              onInput:e=>{const evidence=e.currentTarget.value;l("prsItems",n.prsItems.map((item,index)=>index===J?{...item,evidence}:item));}
                            }),
                            !h &&
                              i(
                                U,
                                {
                                  size: "sm",
                                  kind: "ghost",
                                  icon: "x",
                                  onClick: () =>
                                    l(
                                      "prsItems",
                                      n.prsItems.filter((e, k) => k !== J),
                                    ),
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      ),
                    ),
                    !h &&
                      i(
                        U,
                        {
                          size: "sm",
                          icon: "plus",
                          onClick: () =>
                            l("prsItems", [
                              ...n.prsItems,
                              { word: "", ppk: "", evidence: "" },
                            ]),
                          children: "Add PRS item",
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                N,
                {
                  label: "Fabrics never dyed",
                  hint: "A word of the upper fabric (DOPE DYED), or words that must all be there: TRICOT + 25 GSM. Spaces and dashes do not matter. Also used for backer fabric. A fabric made of parts (TETRON 170 GSM + TRICOT 25 GSM) is skipped only when every part matches.",
                  children: i(
                    "div",
                    {
                      class: "col gap8",
                      children: [
                        n.notDyed.map((w, J) =>
                          i(
                            "div",
                            {
                              class: "row wrap gap8",
                              children: [
                                i(
                                  "input",
                                  {
                                    class: "input",
                                    style: { width: "220px" },
                                    disabled: h,
                                    value: w.word,
                                    placeholder: "e.g. TRICOT + 25 GSM",
                                    onInput: (e) =>
                                      l(
                                        "notDyed",
                                        n.notDyed.map((k, $) =>
                                          $ === J
                                            ? {
                                                ...k,
                                                word: e.target.value.toUpperCase(),
                                              }
                                            : k,
                                        ),
                                      ),
                                  },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "input",
                                  {
                                    class: "input grow",
                                    style: { minWidth: "200px" },
                                    disabled: h,
                                    value: w.note || "",
                                    placeholder: "Why (shown on the line)",
                                    onInput: (e) =>
                                      l(
                                        "notDyed",
                                        n.notDyed.map((k, $) =>
                                          $ === J
                                            ? { ...k, note: e.target.value }
                                            : k,
                                        ),
                                      ),
                                  },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                                !h &&
                                  i(
                                    U,
                                    {
                                      size: "sm",
                                      kind: "ghost",
                                      icon: "x",
                                      onClick: () =>
                                        l(
                                          "notDyed",
                                          n.notDyed.filter((e, k) => k !== J),
                                        ),
                                    },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                        ),
                        !h &&
                          i(
                            "div",
                            {
                              children: i(
                                U,
                                {
                                  size: "sm",
                                  icon: "plus",
                                  onClick: () =>
                                    l("notDyed", [
                                      ...n.notDyed,
                                      { word: "", note: "" },
                                    ]),
                                  children: "Add rule",
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                      ],
                    },
                    void 0,
                    !0,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                N,
                {
                  label: "Colours dyed as another colour",
                  hint: "A word of the order colour (PRINT), or words that must all be there: DIGITAL + PRINT. Spaces and brackets do not matter. The line is dyed in that colour: its lot, shade group and machines are of that colour (clubbed with that colour's orders of the same customer + fabric); the order keeps its own colour. Lower rows win; colour left blank = the order's own colour (an exception to a rule above).",
                  children: i(
                    "div",
                    {
                      class: "col gap8",
                      children: [
                        (n.dyeAs || []).map((w, J) =>
                          i(
                            "div",
                            {
                              class: "row wrap gap8",
                              children: [
                                i(
                                  "input",
                                  {
                                    class: "input",
                                    style: { width: "180px" },
                                    disabled: h,
                                    value: w.word,
                                    placeholder: "e.g. PRINT",
                                    onInput: (e) =>
                                      l(
                                        "dyeAs",
                                        (n.dyeAs || []).map((k, $) =>
                                          $ === J
                                            ? {
                                                ...k,
                                                word: e.target.value.toUpperCase(),
                                              }
                                            : k,
                                        ),
                                      ),
                                  },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "span",
                                  { class: "small muted", children: "dye in" },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "input",
                                  {
                                    class: "input",
                                    style: { width: "140px" },
                                    disabled: h,
                                    value: w.colour || "",
                                    placeholder: "e.g. WHITE",
                                    onInput: (e) =>
                                      l(
                                        "dyeAs",
                                        (n.dyeAs || []).map((k, $) =>
                                          $ === J
                                            ? {
                                                ...k,
                                                colour:
                                                  e.target.value.toUpperCase(),
                                              }
                                            : k,
                                        ),
                                      ),
                                  },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                                i(
                                  "input",
                                  {
                                    class: "input grow",
                                    style: { minWidth: "200px" },
                                    disabled: h,
                                    value: w.note || "",
                                    placeholder: "Note",
                                    onInput: (e) =>
                                      l(
                                        "dyeAs",
                                        (n.dyeAs || []).map((k, $) =>
                                          $ === J
                                            ? { ...k, note: e.target.value }
                                            : k,
                                        ),
                                      ),
                                  },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                                !h &&
                                  i(
                                    U,
                                    {
                                      size: "sm",
                                      kind: "ghost",
                                      icon: "x",
                                      onClick: () =>
                                        l(
                                          "dyeAs",
                                          (n.dyeAs || []).filter(
                                            (e, k) => k !== J,
                                          ),
                                        ),
                                    },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                        ),
                        !h &&
                          i(
                            "div",
                            {
                              children: i(
                                U,
                                {
                                  size: "sm",
                                  icon: "plus",
                                  onClick: () =>
                                    l("dyeAs", [
                                      ...(n.dyeAs || []),
                                      { word: "", colour: "WHITE", note: "" },
                                    ]),
                                  children: "Add rule",
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                      ],
                    },
                    void 0,
                    !0,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          Zi,
          {
            t: "H. Backer fabric of WHITE / BLACK orders",
            d: "Dyed in its own lots: same backer fabric + WHITE or BLACK, all customers together",
            children: [
              i(
                "label",
                {
                  class: "check",
                  children: [
                    i(
                      "input",
                      {
                        type: "checkbox",
                        disabled: h,
                        checked: n.planBacker,
                        onChange: (w) => l("planBacker", w.target.checked),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    "Plan backer fabric lots",
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "grid g3",
                  children: [
                    "Backer fabric heading",
                    "Backer GSM heading",
                    "Backer colour heading",
                  ].map((w, J) =>
                    i(
                      N,
                      {
                        label: w,
                        children: i(
                          "input",
                          {
                            class: "input",
                            disabled: h,
                            value: n.backerHeads[J],
                            onInput: (e) =>
                              l(
                                "backerHeads",
                                n.backerHeads.map((k, $) =>
                                  $ === J ? e.target.value : k,
                                ),
                              ),
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                N,
                {
                  label: "Backer fabric keywords",
                  children: i(
                    jp,
                    {
                      items: n.backerWords,
                      disabled: h,
                      placeholder: "e.g. POLYDULL",
                      onChange: (w) => l("backerWords", w),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          Zi,
          {
            t: "I. Stages - issue ahead, lab dip, finishing",
            d: "A day is issued (frozen) this many working days before dyeing: greige lots are made by then, lab dips the day before dyeing",
            children: i(
              "div",
              {
                class: "grid g4",
                children: [
                  i(
                    N,
                    {
                      label: "Issue days ahead",
                      hint: "2 = dyeing 28th: lots made by 26th, lab dip by 27th",
                      children: i(
                        "input",
                        {
                          class: "input",
                          inputMode: "numeric",
                          disabled: h,
                          value: n.leadDays ?? 2,
                          onInput: (w) => l("leadDays", b(w.target.value)),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                  i(
                    N,
                    {
                      label: "Finishing target (days after dyeing)",
                      hint: "Shown on the finishing list (late after it)",
                      children: i(
                        "input",
                        {
                          class: "input",
                          inputMode: "numeric",
                          disabled: h,
                          value: n.finishDays ?? 4,
                          onInput: (w) => l("finishDays", b(w.target.value)),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                  i(
                    N,
                    {
                      label: "Metres short allowed %",
                      hint: "Fewer metres at finishing than this = the shortfall is re-dyed",
                      children: i(
                        "input",
                        {
                          class: "input",
                          inputMode: "decimal",
                          disabled: h,
                          value: Math.round((n.shortTol ?? 0.02) * 1000) / 10,
                          onInput: (w) =>
                            l("shortTol", b(w.target.value) / 100),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                  i(N,{label:"Jobwork lead time (working days)",hint:"Dyeing finishes at least one working day before Required by.",
                    children:i("input",{class:"input",type:"number",min:1,step:1,disabled:h,value:n.jobworkDays||1,
                      onInput:w=>l("jobworkDays",b(w.target.value))})}),
                  i(N,{label:"Check open Job Cards older than (days)",hint:"An older card nobody issued or closed is asked about before it is dyed. 0 = off.",
                    children:i("input",{class:"input",type:"number",min:0,step:1,disabled:h,value:n.openCardDays??30,
                      onInput:w=>l("openCardDays",Math.trunc(b(w.target.value)))})}),
                  !nathSession && i(N, {
                    label: "Greige check at ISSUE",
                    hint: "TICK = you tick GREIGE OK per lot on Issue plan; lots NOT READY put their order lines on hold and the day is planned again. ALL GO = every lot goes to the greige store (it marks Greige short at lot making).",
                    children: i("select", {
                      class: "input",
                      disabled: h,
                      value: String(n.greigeTick || "TICK").toUpperCase().startsWith("ALL") ? "ALL GO" : "TICK",
                      onChange: (w) => l("greigeTick", w.target.value),
                      children: [
                        i("option", { value: "TICK", children: "TICK - I tick greige OK" }),
                        i("option", { value: "ALL GO", children: "ALL GO - every lot goes" }),
                      ],
                    }),
                  }),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          Zi,
          {
            t: "J. Greige stock report headings",
            d: "Headings of the greige stock report - several names with | (the first one found is used). The sheet (e.g. SUMMARY of the store's register) and its heading row are found by themselves. A row's plan fabric: the greige name map first, then the ERP fabric name column, then the report name.",
            children: i(
              "div",
              {
                class: "grid g3",
                children: [
                  ["fabric", "Fabric / quality (needed)"],
                  ["kg", "Stock kg (needed)"],
                  ["erp", "ERP fabric name (matched first)"],
                  ["gsm", "GSM"],
                  ["width", "Width"],
                  ["lot", "Lot no."],
                  ["rolls", "Rolls"],
                ].map(([w, J]) =>
                  i(
                    N,
                    {
                      label: J,
                      children: i(
                        "input",
                        {
                          class: "input",
                          disabled: h,
                          value:
                            (n.greigeHeads || o.defaults.greigeHeads || {})[
                              w
                            ] || "",
                          onInput: (e) =>
                            l("greigeHeads", {
                              ...(n.greigeHeads ||
                                o.defaults.greigeHeads ||
                                {}),
                              [w]: e.target.value,
                            }),
                        },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                ),
              },
              void 0,
              !1,
              void 0,
              this,
            ),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        !h &&
          i(
            "div",
            {
              class: "row",
              children: [
                i(
                  U,
                  {
                    kind: "ghost",
                    onClick: t,
                    children: "Back to the standard values",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
                i("div", { class: "grow" }, void 0, !1, void 0, this),
                i(
                  U,
                  {
                    kind: "primary big",
                    onClick: f,
                    disabled: !c,
                    children: "Save and re-plan",
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function Zi({ t: p, d: a, children: o }) {
  return i(
    "div",
    {
      class: "card",
      children: [
        i(
          "div",
          {
            class: "hd",
            children: i(
              "div",
              {
                class: "grow",
                children: [
                  i("h3", { children: p }, void 0, !1, void 0, this),
                  a &&
                    i(
                      "div",
                      { class: "small muted", children: a },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "div",
          { class: "bd col gap12", children: o },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function No({ onAdd: p }) {
  let [a, o] = Z(""),
    [r, n] = Z("");
  return i(
    "div",
    {
      class: "row wrap gap8",
      children: [
        i(
          "input",
          {
            class: "input",
            type: "date",
            value: a,
            onInput: (v) => o(v.target.value),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          "input",
          {
            class: "input",
            placeholder: "Holiday name",
            value: r,
            onInput: (v) => n(v.target.value),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        i(
          U,
          {
            size: "sm",
            icon: "plus",
            disabled: !a,
            onClick: () => {
              p({ date: li(a), name: r }), o(""), n("");
            },
            children: "Add holiday",
          },
          void 0,
          !1,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function Lo({ text: p }) {
  let a = si(() => {
    let o = tr(0, "M");
    return (
      o.addData(p),
      o.make(),
      o.createSvgTag({ cellSize: 4, margin: 2, scalable: !0 })
    );
  }, [p]);
  return i(
    "div",
    {
      style: {
        width: "150px",
        height: "150px",
        background: "#fff",
        padding: "4px",
        borderRadius: "8px",
      },
      dangerouslySetInnerHTML: { __html: a },
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
function Yr({ user: p }) {
  let a = u(),
    o = vi(),
    { data: r, reload: n, error: readError } = B("/api/system", [], { live: !1 }),
    [v, c] = Z(null),
    [d, h] = Z("");
  if (!r) return i(T, { read: { error: readError, reload: n } }, void 0, !1, void 0, this);
  let l = nathSession ? [location.origin + PLANNER_BASE] : r.lan || [],
    f = async (g) => {
      h("Reading the Excel planner...");
      let m = await zi("/api/migrate/preview", g[0]);
      if ((h(""), m.ok)) c(m);
      else a(m.error, "err", 9000);
    },
    t = async () => {
      if (
        !(await o({
          title: "Import the Excel planner?",
          danger: !0,
          yes: "Yes, move it",
          text: `Import workbook settings, masters, planning inputs and production history. Confirmed factory limits and sign-in accounts stay in place.
A backup of the app data is made first.`,
        }))
      )
        return;
      h("Moving...");
      let g = await L("/api/migrate/apply", { token: v.token });
      if ((h(""), g.ok))
        a("Workbook imported. Generate a draft to review the plan.", "ok", 8000),
          c(null),
          C();
      else a(g.error, "err", 9000);
    };
  return i(
    "div",
    {
      class: "col gap16",
      style: { maxWidth: "1100px" },
      children: [
        i(
          "div",
          {
            class: "card",
            children: [
              i(
                "div",
                {
                  class: "hd",
                  children: i(
                    "h3",
                    { children: nathSession ? "Open on phones, tablets and TVs" : "Open on phones, tablets and other computers" },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "bd",
                  children:
                    l.length === 0
                      ? i(
                          V,
                          {
                            kind: "warn",
                            children:
                              "This computer is not on a network right now - only this computer can open the planner.",
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        )
                      : i(
                          "div",
                          {
                            class: "row wrap gap24 top",
                            children: [
                              l
                                .slice(0, 2)
                                .map((g) =>
                                  i(
                                    "div",
                                    {
                                      class: "col",
                                      style: { alignItems: "center" },
                                      children: [
                                        i(
                                          Lo,
                                          { text: g },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                        i(
                                          "b",
                                          { class: "mt8", children: g },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                      ],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                                ),
                              i(
                                "div",
                                {
                                  class: "col gap8 grow",
                                  style: { minWidth: "260px" },
                                  children: [
                                    nathSession ? i("div", { children: "1. Use a device that can reach this NathColor server. A localhost link works only on this computer; use the deployed domain or reachable LAN address on other devices." }) : i(
                                      "div",
                                      {
                                        children: [
                                          "1. Connect the phone / tablet to the ",
                                          i(
                                            "b",
                                            { children: "same factory Wi-Fi" },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          " as this computer.",
                                        ],
                                      },
                                      void 0,
                                      !0,
                                      void 0,
                                      this,
                                    ),
                                    i(
                                      "div",
                                      {
                                        children:
                                          "2. Scan the code with the camera (or type the address in the browser).",
                                      },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    i(
                                      "div",
                                      {
                                        children: [
                                          nathSession ? "3. Sign in with your NathColor account. Tip: " : "3. Sign in with your name and PIN. Tip: ",
                                          i(
                                            "b",
                                            { children: "Add to Home Screen" },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                          " to open it like an app.",
                                        ],
                                      },
                                      void 0,
                                      !0,
                                      void 0,
                                      this,
                                    ),
                                    i(
                                      "div",
                                      {
                                        class: "small muted",
                                        children: [
                                          nathSession ? "Open Live board → TV mode to view the production board on a TV." : "This computer must stay on with the planner window open. If it asks to allow incoming connections, click Allow.",
                                          r.platform === "win32" &&
                                            " On Windows the Wi-Fi must be a Private network (Settings > Network & internet > Wi-Fi > this network > Private).",
                                        ],
                                      },
                                      void 0,
                                      !0,
                                      void 0,
                                      this,
                                    ),
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                            ],
                          },
                          void 0,
                          !0,
                          void 0,
                          this,
                        ),
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "grid g2",
            children: [
              i(
                "div",
                {
                  class: "card",
                  children: [
                    i(
                      "div",
                      {
                        class: "hd",
                        children: i(
                          "h3",
                          { children: "Backups" },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      {
                        class: "bd col gap12",
                        children: [
                          i(
                            "div",
                            {
                              class: "small ink2",
                              children:
                                nathSession ? "The planner's data is kept in NathColor's database (MongoDB) and saved after every change:" : "A copy of all data is made every day by itself (kept 30 days) in the data folder:",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "code",
                            {
                              class: "small",
                              style: { wordBreak: "break-all" },
                              children: r.data,
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          r.cloud &&
                            i(
                              V,
                              {
                                kind: "crit",
                                children: [
                                  "This folder is inside ",
                                  r.cloud,
                                  ". Syncing can damage the data - stop the planner, move the whole planner folder out (Windows: C:\\, Mac: your home folder) and start it again.",
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                          i(
                            "div",
                            {
                              class: "row wrap gap8",
                              children: [
                                !nathSession && i(
                                  U,
                                  {
                                    icon: "data",
                                    onClick: async () => {
                                      let g = await L("/api/system/backup", {});
                                      g.ok
                                        ? a("Backup made: " + g.name, "ok")
                                        : a(g.error, "err");
                                    },
                                    children: "Make a backup now",
                                  },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                                i(
                                  x,
                                  {
                                    href: "/api/system/backup.db",
                                    children: "Download a backup copy",
                                  },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              class: "small muted",
                              children:
                                nathSession ? "The download is a planner data file (as planner.db of the planner computer)." : "To move the planner to another computer: copy the whole planner folder (with its data folder) and start it there.",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "card",
                  children: [
                    i(
                      "div",
                      {
                        class: "hd",
                        children: i(
                          "h3",
                          { children: "About" },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      {
                        class: "bd",
                        children: i(
                          Li,
                          {
                            rows: [
                              ["Version", r.version],
                              ["Running on", `${r.host} (${r.platform})`],
                              ["Engine", r.runtime],
                              ["Started", new Date(r.started).toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })],
                              ["Address here", r.local],
                            ],
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        nathSession && p.role === "planner" && i(PlannerWorkbook, { upload: zi, request: L, notify: a, confirm: o, formatDate: I, onDone: () => { n(), C(); } }),
        nathSession && p.role === "planner" && i(NathRestore, { user: p }),
        p.role === "planner" &&
          i(
            "div",
            {
              class: "card",
              children: [
                i(
                  "div",
                  {
                    class: "hd",
                    children: i(
                      "div",
                      {
                        class: "grow",
                        children: [
                          i(
                            "h3",
                            {
                              children:
                                "Excel planner history",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              class: "small muted",
                              children:
                                "Upload JKI Dyeing Planner v10.10 or MES v11.0. Into an empty planner everything is moved; otherwise only its past days are added.",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
                i(
                  "div",
                  {
                    class: "bd col gap12",
                    children: [!v && i(MergedHistory, { get: (q) => L(q), request: L, notify: a, confirm: o, formatDate: I, key: "merged" }), !v && i(Reconciliation, { request: L, key: "reconciliation" }), !v
                      ? i(
                          "div",
                          {
                            style: { maxWidth: "520px" },
                            children: i(
                              Ii,
                              {
                                label: "Excel planner workbook (.xlsm)",
                                multiple: !1,
                                accept: ".xlsm,.xlsx",
                                onFiles: f,
                                busy: d,
                              },
                              void 0,
                              !1,
                              void 0,
                              this,
                            ),
                          },
                          void 0,
                          !1,
                          void 0,
                          this,
                        )
                      : !v.empty ? i(HistoryPreview, { preview: v, request: L, notify: a, onDone: () => { c(null); C(); }, onCancel: () => c(null) })
                      : i(
                          X,
                          {
                            children: [
                              i(
                                V,
                                {
                                  kind: "info",
                                  children: v.unsupported?.length ? ["Found in the workbook:", i("div", { class: "small", role: "note", style: { color: "var(--warn-text)", marginTop: "4px" }, children: "Not migrated: " + v.unsupported.join(" ") }, void 0, !1, void 0, this)] : "Found in the workbook:",
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                              i(
                                "div",
                                {
                                  class: "grid g4 small",
                                  children: Object.entries(v.counts).map(
                                    ([g, m]) =>
                                      i(
                                        "div",
                                        {
                                          children: [
                                            i(
                                              "b",
                                              { children: P(m) },
                                              void 0,
                                              !1,
                                              void 0,
                                              this,
                                            ),
                                            " ",
                                            i(
                                              "span",
                                              {
                                                class: "muted",
                                                children: g
                                                  .replace(/([A-Z])/g, " $1")
                                                  .toLowerCase(),
                                              },
                                              void 0,
                                              !1,
                                              void 0,
                                              this,
                                            ),
                                          ],
                                        },
                                        void 0,
                                        !0,
                                        void 0,
                                        this,
                                      ),
                                  ),
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                              i(
                                "div",
                                {
                                  class: "row gap8",
                                  children: [
                                    i(
                                      U,
                                      {
                                        onClick: () => c(null),
                                        children: "Cancel",
                                      },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    i(
                                      U,
                                      {
                                        kind: "primary",
                                        onClick: t,
                                        disabled: !!d,
                                        children: d || "Move it into the app",
                                      },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                            ],
                          },
                          void 0,
                          !0,
                          void 0,
                          this,
                        )],
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
        p.role === "planner" &&
          r.audit &&
          i(
            "div",
            {
              class: "card",
              children: [
                i(
                  "div",
                  {
                    class: "hd",
                    children: [
                      i(
                        "h3",
                        { children: "Activity" },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      i(
                        "span",
                        { class: "small muted", children: "last 200 changes" },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
                i(
                  "div",
                  {
                    class: "bd",
                    children: i(
                      j,
                      {
                        rows: r.audit,
                        keyOf: (g) => g.id,
                        cols: [
                          {
                            h: "When",
                            r: (g) =>
                              i(
                                "span",
                                {
                                  class: "nowrap small",
                                  children: new Date(
                                    g.at * 1000,
                                  ).toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }),
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                          },
                          { h: "Who", r: (g) => g.user },
                          { h: "What", r: (g) => g.action },
                          {
                            h: "Detail",
                            cls: "wrap",
                            r: (g) =>
                              i(
                                "span",
                                { class: "small ink2", children: g.detail },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                          },
                        ],
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function Zr({ user: p, route: a }) {
  let o = a.q.get("q") || "",
    { data: r, error: searchError, reload: retrySearch } = B("/api/search?q=" + encodeURIComponent(o), [o]),
    [n, v] = Z(null),
    [c, d] = Z(null);
  if (!o)
    return i(
      S,
      { icon: "search", title: "Type in the search box above" },
      void 0,
      !1,
      void 0,
      this,
    );
  if(searchError) return i(PlanRequestError,{message:searchError,retry:retrySearch});
  if (!r) return i(T, {}, void 0, !1, void 0, this);
  let h = !r.lines.length && !r.lots.length && !r.tracker.length;
  return i(
    "div",
    {
      class: "col gap16",
      children: [
        i(ClosurePanel,{closures:r.closures}),
        i(
          "div",
          {
            class: "ink2",
            children: [
              "Results for ",
              i("b", { children: o }, void 0, !1, void 0, this),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        r.lineTotal>r.lines.length && i(V,{kind:'info',children:[`Showing ${r.lines.length} of ${r.lineTotal} order lines. `,i('a',{href:'#/orders?'+new URLSearchParams({q:o,all:'1'}),children:'Open complete Orders search'})]}),
        h &&
          i(
            S,
            {
              icon: "search",
              title: "Nothing found",
              children: "Try a shorter part of the number or name.",
            },
            void 0,
            !1,
            void 0,
            this,
          ),
        r.lines.length > 0 &&
          i(
            "div",
            {
              class: "card",
              children: [
                i(
                  "div",
                  {
                    class: "hd",
                    children: [
                      i(
                        "h3",
                        { children: "Order lines" },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      i(
                        "span",
                        { class: "badge", children: r.lines.length },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
                i(
                  "div",
                  {
                    class: "bd",
                    style: { padding: "8px 0 0" },
                    children: i(
                      j,
                      {
                        max: !1,
                        rows: r.lines,
                        keyOf: (l) => l.i,
                        onRow: v,
                        cols: [
                          { h: "Customer", cls: "wrap", r: (l) => l.cust },
                          { h: "Order", r: (l) => l.order },
                          { h: "Order ID", r: (l) => l.oid },
                          {
                            h: "Colour",
                            r: (l) =>
                              i(
                                "div",
                                {
                                  class: "row gap4",
                                  children: [
                                    l.shade &&
                                      i(
                                        ri,
                                        { name: l.shade },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                    l.colour,
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                          },
                          { h: "Fabric", cls: "wrap", r: (l) => l.fabric },
                          {
                            h: "Status",
                            r: (l) =>
                              i(
                                M,
                                { children: l.status },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                          },
                          {
                            h: "Req. check",
                            r: (l) =>
                              i(Ti, { r: l.risk }, void 0, !1, void 0, this),
                          },
                          { h: "Lot refs", cls: "ids", r: (l) => l.ref },
                          {
                            h: "Manual lots",
                            cls: "ids",
                            r: (l) => l.openLots,
                          },
                        ],
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
        r.lots.length > 0 &&
          i(
            "div",
            {
              class: "card",
              children: [
                i(
                  "div",
                  {
                    class: "hd",
                    children: [
                      i("h3", { children: "Lots" }, void 0, !1, void 0, this),
                      i(
                        "span",
                        { class: "badge", children: r.lots.length },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
                i(
                  "div",
                  {
                    class: "bd",
                    style: { padding: "8px 0 0" },
                    children: i(
                      j,
                      {
                        max: !1,
                        rows: r.lots,
                        keyOf: (l) => l.k,
                        onRow: (l) => l.ref && d(l.ref),
                        cols: [
                          { h: "Day", r: (l) => I(l.date, "ddd dd-mmm") },
                          {
                            h: "Lot ref",
                            r: (l) =>
                              i(
                                "b",
                                { children: l.ref },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                          },
                          { h: "Kg", n: !0, r: (l) => R(l.kg) },
                          {
                            h: "Colour",
                            r: (l) =>
                              i(
                                "div",
                                {
                                  class: "row gap4",
                                  children: [
                                    i(
                                      ri,
                                      { name: l.shade },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    l.colour,
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                          },
                          { h: "Customer", cls: "wrap", r: (l) => l.cust },
                          { h: "Order IDs", cls: "ids", r: (l) => l.ids },
                          {
                            h: "Manual lots",
                            cls: "ids",
                            r: (l) => l.openLots,
                          },
                        ],
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
        r.tracker.length > 0 &&
          i(
            "div",
            {
              class: "card",
              children: [
                i(
                  "div",
                  {
                    class: "hd",
                    children: [
                      i(
                        "h3",
                        { children: "Tracker (issued days)" },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      i(
                        "span",
                        { class: "badge", children: r.tracker.length },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                    ],
                  },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
                i(
                  "div",
                  {
                    class: "bd",
                    style: { padding: "8px 0 0" },
                    children: i(
                      j,
                      {
                        max: !1,
                        rows: r.tracker,
                        keyOf: (l) => l.id,
                        cols: [
                          {
                            h: "Plan date",
                            r: (l) => I(l.plan_date, "ddd dd-mmm"),
                          },
                          { h: "Lot refs", cls: "ids", r: (l) => l.refs },
                          { h: "Customer", cls: "wrap", r: (l) => l.cust },
                          { h: "Order ID", r: (l) => l.oid },
                          {
                            h: "Plan qty",
                            n: !0,
                            r: (l) => P(l.plan_qty, 1) + " " + l.uom,
                          },
                          {
                            h: "Status",
                            r: (l) =>
                              l.status
                                ? i(
                                    M,
                                    { children: l.status },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  )
                                : "open",
                          },
                          {
                            h: "Manual lot no.",
                            cls: "ids",
                            r: (l) => l.manual_lots,
                          },
                        ],
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
              ],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
        n &&
          i(
            ep,
            { line: n, user: p, onClose: () => v(null) },
            void 0,
            !1,
            void 0,
            this,
          ),
        c &&
          i(
            Bi,
            { lotRef: c, user: p, onClose: () => d(null) },
            void 0,
            !1,
            void 0,
            this,
          ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function Or({ user: p, route }) {
  const focus=route.q.get("q")||"";
  const [selected,selectMaterial]=Z(null);
  const materialAccess=(p.plannerRoles||[p.role]).some(role=>['planner','director','dyehouse','greige'].includes(role));
  const [query,setQuery]=Z(focus);
  const [jwSel,setJwSel]=Z(new Set()),[jwNote,setJwNote]=Z(""),[jwBusy,setJwBusy]=Z(false);
  let a = u(),
    { data: o, reload: r, error } = B("/api/jobwork"),
    [c, d] = Z(focus?"all":"open"),
    h = p.role === "planner";
  s(()=>{d(focus?"all":"open");setQuery(focus);},[focus]);
  if (!o) return error ? i(PlanRequestError,{message:error,retry:r}) : i(T, {});
  let f = o.items.filter(
      (g) => (!query.trim() || [g.id,g.challan,g.party,g.fabric,g.colour,g.lot].join(" ").toUpperCase().includes(query.trim().toUpperCase())) &&
        (c === "all" || (!g.closed && (c === "open" || (c === "wait" && g.waiting)))),
    ),
    t = o.items.filter((g) => g.waiting && !g.closed).length;
  const jwPick=(rows,on)=>setJwSel(old=>{const n=new Set(old);for(const g of rows)on?n.add(g.id):n.delete(g.id);return n;});
  const jwChosen=o.items.filter(g=>jwSel.has(g.id)),jwOpen=jwChosen.filter(g=>!g.closed),jwManual=jwChosen.filter(g=>g.closedBy);
  const jwAct=async close=>{
    const ids=(close?jwOpen:jwManual).map(g=>g.id);
    if(close&&!jwNote.trim())return a("Record why the Jobwork lines are closed.","err",7000);
    setJwBusy(true);
    const res=await L(close?"/api/jobwork/close":"/api/jobwork/reopen",{ids,note:jwNote.trim()});
    setJwBusy(false);
    if(!res.ok)return a(res.error||"Could not save.","err",9000);
    setJwSel(new Set());setJwNote("");
    a(`${res.changed||0} Jobwork line(s) ${close?"closed - they leave future plans":"reopened"}.`,"ok");r();
  };
  return i(
    "div",
    {
      class: "col gap16",
      children: [
        selected && i(JobworkMaterial,{item:selected,request:L,onClose:()=>selectMaterial(null),onSaved:r},selected.id),
        i(
          "div",
          {
            class: "grid g2",
            children: [
              i(
                "div",
                {
                  class: "card",
                  children: [
                    i(
                      "div",
                      {
                        class: "hd",
                        children: i(
                          "h3",
                          { children: "Jobwork list" },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      {
                        class: "bd col gap12",
                        children: [
                          o.file
                            ? i(
                                "div",
                                {
                                  class: "small ink2",
                                  children: [
                                    i(
                                      "b",
                                      { children: o.file.name },
                                      void 0,
                                      !1,
                                      void 0,
                                      this,
                                    ),
                                    " - imported ",
                                    hi(o.file.imported_at),
                                    " by ",
                                    o.file.by,
                                    " - ",
                                    o.items.length,
                                    " lines",
                                  ],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              )
                            : i(
                                V,
                                {
                                  kind: "info",
                                  children: "No jobwork list imported yet.",
                                },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                          i(
                            "div",
                            {
                              class: "row wrap gap8",
                              children: [
                                i(x,{href:"/api/export/jobwork.xlsx",kind:"primary",children:"Download Jobwork Excel"}),
                                h && i("a",{class:"btn outline",href:"/imports/jobwork",children:"Upload Excel / Fileback"}),
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "card",
                  children: [
                    i(
                      "div",
                      {
                        class: "hd",
                        children: i(
                          "h3",
                          { children: "How it works" },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i(
                      "div",
                      {
                        class: "bd col gap8 small ink2",
                        children: [
                          i(
                            "div",
                            {
                              children:
                                "1. Download the list and add new rows with blank Jobwork IDs. The app assigns IDs and calculates KG when a verified conversion is available.",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              children: [
                                "2. ",
                                i(
                                  "b",
                                  { children: "Greige Received Date" },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                                " lets the planner schedule a line. Record the measured customer receipt under Material before issue.",
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              children:
                                "3. Keep the ID when editing an existing order. Blank cells keep saved values. Upload the same file to preview and save changes.",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              children: [
                                "4. Status ",
                                i(
                                  "b",
                                  { children: "Closed" },
                                  void 0,
                                  !1,
                                  void 0,
                                  this,
                                ),
                                " removes an order from future plans. Issued lots and production history stay on record.",
                              ],
                            },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                          i(
                            "div",
                            {
                              children:
                                "Jobwork lots are clubbed only within the same party and never with ERP orders.",
                            },
                            void 0,
                            !1,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "card",
            children: [
              i(
                "div",
                {
                  class: "hd",
                  children: [
                    i(
                      "h3",
                      { class: "grow", children: "Jobwork lines" },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                    i("input",{class:"input",type:"search","aria-label":"Search Jobwork",placeholder:"ID, challan, party or lot",
                      style:{maxWidth:"100%",minWidth:0},value:query,onInput:e=>setQuery(e.target.value)}),
                    i(
                      pi,
                      {
                        value: c,
                        onChange: d,
                        options: [
                          ["open", "Open"],
                          ["wait", `Waiting for greige (${t})`],
                          ["all", "All"],
                        ],
                      },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: "bd col gap8",
                  children: [h&&jwSel.size>0&&i("div",{class:"selbar",role:"region","aria-label":"Selected Jobwork lines",children:[
                    i("span",{children:`${jwSel.size} selected`}),
                    jwOpen.length>0&&i("input",{class:"input",style:{minWidth:"220px"},placeholder:"Why closed (required)",value:jwNote,disabled:jwBusy,"aria-label":"Why the Jobwork lines are closed",onInput:e=>setJwNote(e.target.value)}),
                    jwOpen.length>0&&i(U,{size:"sm",kind:"danger",disabled:jwBusy,onClick:()=>jwAct(true),children:jwBusy?"Saving…":`Close ${jwOpen.length} line(s)`}),
                    jwManual.length>0&&i(U,{size:"sm",disabled:jwBusy,onClick:()=>jwAct(false),children:`Reopen ${jwManual.length} closed here`}),
                    i(U,{size:"sm",kind:"ghost",disabled:jwBusy,onClick:()=>setJwSel(new Set()),children:"Clear selection"})]}),
                  i(
                    j,
                    {
                      rows: f,
                      keyOf: (g) => g.id,
                      empty: i(
                        S,
                        { icon: "truck", title: "No jobwork lines" },
                        void 0,
                        !1,
                        void 0,
                        this,
                      ),
                      cols: [
                        ...(h?[{h:i("input",{type:"checkbox","aria-label":"Select the Jobwork lines shown",disabled:!f.length,checked:f.length>0&&f.every(g=>jwSel.has(g.id)),onChange:e=>jwPick(f,e.target.checked)}),
                          r:g=>i("input",{type:"checkbox","aria-label":"Select Jobwork "+g.id,checked:jwSel.has(g.id),onChange:e=>jwPick([g],e.target.checked)})}]:[]),
                        ...(materialAccess?[{h:"Customer stock",r:g=>i("button",{type:"button",class:"btn outline small",
                          onClick:()=>selectMaterial(g),children:"Material","aria-label":"Material for "+g.id})}]:[]),
                        {
                          h: "Jobwork ID",
                          r: (g) =>
                            i(
                              X,
                              {
                                children: [
                                  i(
                                    "span",
                                    {
                                      class: "num bold nowrap",
                                      children: g.id,
                                    },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                  i(
                                    "div",
                                    {
                                      class: "small muted nowrap",
                                      children: [
                                        "Challan ",
                                        g.challan,
                                        g.chDate
                                          ? " - " + I(g.chDate, "dd-mmm")
                                          : "",
                                      ],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                        },
                        { h: "Party", cls: "wrap", r: (g) => g.party },
                        {
                          h: "Fabric / colour",
                          cls: "wrap",
                          r: (g) =>
                            i(
                              X,
                              {
                                children: [
                                  g.fabric + (g.gsm ? ` (${g.gsm} GSM)` : ""),
                                  i(
                                    "div",
                                    {
                                      class: "row gap4 mt8",
                                      children: [
                                        g.plan &&
                                          g.plan.shade &&
                                          i(
                                            ri,
                                            { name: g.plan.shade },
                                            void 0,
                                            !1,
                                            void 0,
                                            this,
                                          ),
                                        i(
                                          "span",
                                          {
                                            class: "small",
                                            children: g.colour,
                                          },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                      ],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                        },
                        {
                          h: "Qty",
                          n: !0,
                          r: (g) =>
                            i(
                              X,
                              {
                                children: [
                                  P(g.qty, 4),
                                  " ",
                                  i(
                                    "span",
                                    { class: "muted small", children: g.uom },
                                    void 0,
                                    !1,
                                    void 0,
                                    this,
                                  ),
                                  g.uom!=="KGS" && i("div",{class:"small muted",children:g.kg>0?P(g.kg,4)+" KG":"KG unverified"}),
                                  g.plan?.pendQty > 0
                                    ? i("div",{class:"small muted",children:P(g.plan.pendQty,4)+" "+g.uom+" to dye"})
                                    : null,
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                        },
                        {
                          h: "Greige in / required",
                          r: (g) =>
                            i(
                              "span",
                              {
                                class: "nowrap",
                                children: [
                                  g.received
                                    ? g.received > 1
                                      ? I(g.received, "dd-mmm")
                                      : "Yes"
                                    : i(
                                        M,
                                        { kind: "warn", children: "Not yet" },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      ),
                                  i(
                                    "div",
                                    {
                                      class: "small muted",
                                      children: [
                                        "need ",
                                        I(g.reqBy, "dd-mmm") || "-",g.deliveryStatus && " · "+g.deliveryStatus,
                                      ],
                                    },
                                    void 0,
                                    !0,
                                    void 0,
                                    this,
                                  ),
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                        },
                        {
                          h: "Plan",
                          r: (g) =>
                            i(
                              X,
                              {
                                children: [
                                  g.plan
                                    ? i(
                                        M,
                                        { children: g.plan.status },
                                        void 0,
                                        !1,
                                        void 0,
                                        this,
                                      )
                                    : g.closed
                                      ? i(
                                          M,
                                          { children: "Closed" },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        )
                                      : i(
                                          "span",
                                          {
                                            class: "muted small",
                                            children: "re-plan",
                                          },
                                          void 0,
                                          !1,
                                          void 0,
                                          this,
                                        ),
                                  (g.plan?.delay || g.plan?.waitDetail) && i("details",{children:[i("summary",{children:"Why delayed"}),g.plan.delay || g.plan.waitDetail]}),
                                  g.plan && g.plan.start
                                    ? i(
                                        "div",
                                        {
                                          class: "small nowrap mt8",
                                          children: [
                                            "dye ",
                                            I(g.plan.start, "ddd dd-mmm"),
                                          ],
                                        },
                                        void 0,
                                        !0,
                                        void 0,
                                        this,
                                      )
                                    : null,
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                        },
                        {
                          h: "Lot refs",
                          cls: "ids",
                          r: (g) => (g.plan ? g.plan.ref : ""),
                        },
                        {
                          h: "Swatch / remarks",
                          cls: "wrap",
                          r: (g) =>
                            i(
                              "span",
                              {
                                class: "small",
                                children: [
                                  g.swatch,
                                  g.swatch && g.remarks ? " - " : "",
                                  g.remarks,
                                ],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                        },
                      ],
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  )],
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
var qo = {
    Done: { k: "done", i: "check", t: "Done" },
    "Part done": { k: "part", i: "half", t: "Part done" },
    "Not done": { k: "not", i: "x", t: "Not done" },
  },
  Yp = (p) => qo[p.closing] || { k: "wait", i: "minus", t: "Waiting" };
function To({ snapshot }) {
  let [p, a] = Z(Date.now());
  let base = Ki({ snapshot: null, received: Date.now() });
  if (base.current.snapshot !== snapshot) base.current = { snapshot, received: Date.now() };
  const clock = Number(snapshot) > 0 ? new Date((snapshot - 25569) * 86400000 + Math.max(0, p - base.current.received)) : new Date(p);
  return (
    s(() => {
      let o = setInterval(() => a(Date.now()), 5000);
      return () => clearInterval(o);
    }, []),
    i(
      "span",
      {
        class: "lv-clock",
        children: clock.toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          ...(Number(snapshot) > 0 ? { timeZone: "UTC" } : {}),
        }),
      },
      void 0,
      !1,
      void 0,
      this,
    )
  );
}
function Co(p) {
  let [a, o] = Z({ w: 0, h: 0 });
  return (
    s(() => {
      let r = p.current;
      if (!r) return;
      let n = () =>
          o((c) =>
            c.w === r.clientWidth && c.h === r.clientHeight
              ? c
              : { w: r.clientWidth, h: r.clientHeight },
          ),
        v = new ResizeObserver(n);
      return v.observe(r), n(), () => v.disconnect();
    }, [p.current]),
    a
  );
}
function Fo(p, a, o, r, n) {
  let v = { c: 1, s: 0, th: 0 };
  for (let c = 1; c <= Math.max(1, p); c++) {
    let d = Math.ceil(p / c),
      h = (a - r * (c - 1)) / c,
      l = (o - r * (d - 1)) / d,
      f = Math.min(h / n, l);
    if (f > v.s) v = { c, s: f, th: l };
  }
  return v;
}

// 1.5.2 live board: one card per machine with every batch of the day - status, batch no., colour, manual lot no., kg,
// then customer and material. Statuses reflect recorded closings only; TV mode fits the machine cards to the screen.
var lvKind = (l) => (l.kind === "carry" ? "CARRIED" : l.kind === "redye" || l.kind === "short" ? "RE-DYE" : ""),
  lvCust = (x) =>
    String(x || "")
      .replace(/[\s,]*\b(PVT\.?\s*LTD\.?|PRIVATE\s+LIMITED|PVT\.?|LTD\.?|LIMITED|LLP)(?=[\s,.()-]|$)/gi, "")
      .replace(/\(\s*\)/g, "")
      .replace(/\s{2,}/g, " ")
      .trim(),
  lvFab = (x) =>
    String(x || "")
      .replace(/\bFABRICS?\b/gi, "")
      .replace(/\(\s*(\d+)\s*GSM\s*\)/gi, "$1G")
      .replace(/(\d+)\s*GSM\b/gi, "$1G")
      .replace(/\s{2,}/g, " ")
      .replace(/\s+([),])/g, "$1")
      .trim(),
  lvLot = (x) => {
    let a = String(x || "")
      .split(/\s*,\s*/)
      .filter(Boolean);
    return a.length > 1 ? `${a[0]} +${a.length - 1}` : a[0] || "";
  };
function LvBatch({ l: p }) {
  let o = Yp(p),
    r = lvKind(p),
    n = lvCust(p.cust) || p.cust || "",
    v = p.greige === "SHORT";
  return i("div", {
    class: `lv2-b ${o.k}`,
    title: [
      `B${p.batch} ${p.colour} - ${R(p.kg)} kg${p.manualLot ? " - lot " + p.manualLot : ""}`,
      p.cust || "",
      p.fabric || "",
      o.t,
    ].filter(Boolean).join("\n"),
    children: [
      i("span", {
        class: `lv2-st ${o.k}`,
        role: "img",
        "aria-label": o.t,
        children: i(F, { n: o.i }),
      }),
      i("b", { class: "lv2-bn", children: ["B", p.batch] }),
      i("div", {
        class: "lv2-l1",
        children: [
          i("i", { class: `sw sw${p.seq || 3}` }),
          i("span", { class: "lv2-col", children: p.colour }),
          r && i("span", { class: "lv2-tag", children: r }),
          v
            ? i("span", { class: "lv2-tag bad", children: "GREIGE SHORT" })
            : i("span", {
                class: `lv2-lot ${p.manualLot ? "" : "none"}`,
                title: p.manualLot ? "Lot " + p.manualLot : "No manual lot no. yet",
                children: lvLot(p.manualLot) || "\u2013",
              }),
          i("span", { class: "lv2-kg", children: [R(p.kg), " kg"] }),
        ],
      }),
      i("div", {
        class: "lv2-l2",
        children: [
          i("span", { class: "lv2-cust", children: n }),
          i("span", { class: "lv2-fab", children: lvFab(p.fabric) || p.fabric }),
        ],
      }),
    ],
  });
}
function LvCard({ mc: p, lots: a }) {
  let o = a.find((f) => !f.closing) || null,
    r = a.filter((f) => f.closing === "Done").length,
    n = a.filter((f) => f.closing === "Not done").length,
    v = a.filter((f) => f.closing === "Part done").length,
    c = !o,
    d = o || a[a.length - 1],
    h = a.reduce((f, t) => f + (t.kg || 0), 0);
  return i("div", {
    class: `lv-card2 ${c ? (n ? "end-bad" : v ? "end-part" : "end-ok") : ""} sh${d.seq || 3}`,
    children: [
      i("div", {
        class: "lv2-h",
        children: [
          i("span", { class: "lv2-mc", children: p }),
          c &&
            i("span", {
              class: `lv2-end ${n ? "bad" : v ? "part" : "ok"}`,
              children: [i(F, { n: n ? "x" : v ? "half" : "check" }), n ? `${n} not done` : v ? `${v} part done` : "All done"],
            }),
          i("span", { class: "lv2-sum", children: [i("b", { children: [r, "/", a.length] }), " done · ", R(h), " kg"] }),
        ],
      }),
      i("div", { class: "lv2-list", children: a.map((f) => i(LvBatch, { l: f })) }),
    ],
  });
}
function LvGrid({ lots: p, tv: a }) {
  let o = Ki(null),
    r = Co(o),
    [k, y] = Z(1),
    [W, Y] = Z(22),
    x = Ki(""),
    n = [],
    v = new Map();
  for (let d of p) {
    if (!v.has(d.mc)) v.set(d.mc, []), n.push(d.mc);
    v.get(d.mc).push(d);
  }
  for (let d of n) v.get(d).sort((h, l) => (h.batch || 0) - (l.batch || 0));
  let nb = Math.max(1, ...n.map((d) => v.get(d).length)),
    sg = p.reduce((t, l) => t + String(l.colour || "").length + String(l.manualLot || "").length + String(l.cust || "").length + String(l.fabric || "").length, 0),
    fk = `${r.w}x${r.h}:${n.length}:${nb}:${p.length}:${sg}`,
    c = null;
  a = a && r.w >= 900 && r.h >= 360 && window.innerWidth > 1000 && window.innerWidth >= window.innerHeight;
  if (a && r.w > 0 && r.h > 0) {
    // the type size that lets every card (machine name + all its batches, two lines each) fit: try every column count
    let g = Math.max(6, Math.round(Math.min(r.w, r.h * 1.8) / 160)),
      eh = 2.95 + nb * 2.5,
      ew = W,
      L = [];
    for (let cc = 1; cc <= Math.max(1, n.length); cc++) {
      let rows = Math.ceil(n.length / cc),
        cw = (r.w - g * (cc - 1)) / cc,
        ch = (r.h - g * (rows - 1)) / rows - 4,
        f = Math.min(ch / eh, cw / ew);
      L.push({ c: cc, f, rows, wem: cw / f });
    }
    // the biggest type; when another layout is nearly as big (4%) but gives wider cards (less text cut), take that one
    let fm = Math.max(...L.map((e) => e.f)),
      b = L.filter((e) => e.f >= fm * 0.96).sort((e, q) => q.wem - e.wem || q.f - e.f)[0];
    c = {
      gridTemplateColumns: `repeat(${b.c}, minmax(0, 1fr))`,
      gridTemplateRows: `repeat(${b.rows}, minmax(0, 1fr))`,
      gap: g + "px",
      fontSize: Math.max(6, b.f * k).toFixed(2) + "px",
    };
  }
  // after drawing: if a card still runs over, take the type size down a little until all fit
  s(() => {
    if (!a || !o.current || !r.w) return;
    if (x.current !== fk) {
      x.current = fk;
      let fs = parseFloat(getComputedStyle(o.current).fontSize) || 14,
        ws = (e, gp) => (e ? [...e.children].reduce((t, q) => t + q.scrollWidth, 0) + Math.max(0, e.children.length - 1) * gp * fs : 0),
        w = [...o.current.querySelectorAll(".lv2-b")]
          .map((e) => Math.max(3.2 * fs + ws(e.children[2], 0.35), 1.3 * fs + ws(e.children[3], 0.45 * 0.9)) / fs + 1.8)
          .sort((q, z) => q - z),
        nw = w.length ? Math.min(28, Math.max(21, w[Math.floor(w.length * 0.5)])) : 22;
      if (Math.abs(nw - W) > 0.25 || k !== 1) {
        Y(nw), y(1);
        return;
      }
    }
    let over = [...o.current.children].some((e) => e.scrollHeight > e.clientHeight + 1);
    if (over && k > 0.5) y(k * 0.95);
  });
  return i("div", {
    class: `lv-grid2 ${a ? "fit" : ""}`,
    ref: o,
    style: c,
    children: n.map((d) => i(LvCard, { mc: d, lots: v.get(d) })),
  });
}
function LvStage({ title: p, x: a, icon: o, what: r, today: n }) {
  if (!a)
    return i("div", {
      class: "lv-chip",
      children: [
        i(F, { n: o }),
        i("div", {
          class: "lv-chip-b",
          children: [
            i("div", { class: "lv-chip-t", children: p }),
            i("div", { class: "lv-chip-v muted", children: "No issued day for this stage yet" }),
          ],
        }),
      ],
    });
  let v = a.counts,
    c = r === "lab",
    d = c ? v.lab : v.lots,
    h = c ? v.labOk : v.made,
    l = c ? v.labNot : v.short,
    f = c ? a.labBy : a.greigeBy,
    t = a.lots.filter((b) => (c ? b.labdip === "NEEDED" && b.lab !== "OK" : b.greige !== "MADE")),
    g = (n || ii()) > f && t.length > 0;
  return i("div", {
    class: `lv-chip ${g ? "late" : ""}`,
    children: [
      i(F, { n: o }),
      i("div", {
        class: "lv-chip-b",
        children: [
          i("div", {
            class: "lv-chip-t",
            children: [p, i("span", { children: ["for ", I(a.day, "ddd dd-mmm"), " - due ", I(f, "ddd")] }), g && i("span", { class: "lv-late", children: "LATE" })],
          }),
          i("div", {
            class: "lv-chip-v",
            children: [
              i("span", { children: [i("b", { children: [h, "/", d] }), c ? " OK" : " made"] }),
              l > 0 && i("span", { class: "bad", children: [i("b", { children: l }), c ? " not OK" : " short"] }),
              i("span", { children: [i("b", { children: t.length }), " to do"] }),
            ],
          }),
        ],
      }),
    ],
  });
}
function LvStrip({ r: p }) {
  let a = p.finishing,
    o = p.next;
  return i("div", {
    class: "lv-strip",
    children: [
      i(LvStage, { title: "Lab dip", x: p.lab, icon: "flask", what: "lab", today: p.today }),
      i(LvStage, { title: "Lot making", x: p.greige, icon: "roll", what: "greige", today: p.today }),
      i("div", {
        class: `lv-chip ${a.late ? "late" : ""}`,
        children: [
          i(F, { n: "ruler" }),
          i("div", {
            class: "lv-chip-b",
            children: [
              i("div", { class: "lv-chip-t", children: ["Finishing", i("span", { children: [R(a.readyKg), " kg ready"] })] }),
              i("div", {
                class: "lv-chip-v",
                children: [
                  i("span", { children: [i("b", { children: P(a.ready) }), " ready"] }),
                  i("span", { class: a.late ? "bad" : "", title: "past the finishing target", children: [i("b", { children: P(a.late) }), " late"] }),
                  i("span", { title: "finished today", children: [i("b", { children: P(a.today) }), " today"] }),
                ],
              }),
            ],
          }),
        ],
      }),
      i("div", {
        class: "lv-chip",
        children: [
          i(F, { n: "issue" }),
          i("div", {
            class: "lv-chip-b",
            children: [
              i("div", { class: "lv-chip-t", children: ["Next day to issue", o && i("span", { children: I(o.day, "ddd dd-mmm") })] }),
              i("div", {
                class: "lv-chip-v",
                children: o
                  ? [
                      i("span", { children: [i("b", { children: o.lots }), " lots"] }),
                      i("span", { class: o.issued ? "ok" : "warn", children: o.issued ? "issued" : "not issued yet" }),
                    ]
                  : i("span", { children: "-" }),
              }),
            ],
          }),
        ],
      }),
      i("div", {
        class: "lv-chip",
        children: [
          i(F, { n: "repeat" }),
          i("div", {
            class: "lv-chip-b",
            children: [
              i("div", { class: "lv-chip-t", children: "Re-dye" }),
              i("div", {
                class: "lv-chip-v",
                children: i("span", { class: p.redye ? "warn" : "", children: [i("b", { children: p.redye }), " waiting"] }),
              }),
            ],
          }),
        ],
      }),
    ],
  });
}
function liveBoardPath(tv) {
  const params=new URLSearchParams();
  if(tv) params.set('tv','1');
  if(new URLSearchParams(window.location.search).get('schedule')==='upcoming') params.set('schedule','upcoming');
  return '/live'+(params.size?'?'+params:'');
}
function Ep({tv,controls,notice}) {
  return i(LiveBoard,{tv,controls,notice,enterTV:()=>ci(liveBoardPath(true))});
}
function Bo({ d: p, today: a }) {
  let o = p.lots,
    r = { done: 0, part: 0, not: 0, wait: 0 },
    n = 0;
  for (let c of o) {
    r[Yp(c).k]++;
    if (c.closing === "Done" || c.closing === "Part done") n += Number(c.kgDone ?? (c.closing === "Done" ? c.kg : 0)) || 0;
  }
  let v = Math.max(1, o.length);
  return i(
    "div",
    {
      class: "lv-sum",
      children: [
        i(
          "div",
          {
            class: "lv-sum-t",
            children: [
              "Dyeing ",
              p.day === a ? "today" : I(p.day, "ddd dd-mmm"),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "lv-sum-main",
            children: [
              i("b", { children: r.done }, void 0, !1, void 0, this),
              i(
                "span",
                { children: ["/ ", o.length, " lots done"] },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "lv-bar",
            role: "img",
            "aria-label": `${r.done} done, ${r.part} part, ${r.not} not done, ${r.wait} waiting`,
            children: [
              i(
                "i",
                { class: "done", style: { width: (r.done / v) * 100 + "%" } },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "i",
                { class: "part", style: { width: (r.part / v) * 100 + "%" } },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "i",
                { class: "not", style: { width: (r.not / v) * 100 + "%" } },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "lv-sum-k",
            children: [
              i(
                "span",
                {
                  class: "part",
                  children: [
                    i(F, { n: "half" }, void 0, !1, void 0, this),
                    r.part,
                    " part",
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "span",
                {
                  class: "not",
                  children: [
                    i(F, { n: "x" }, void 0, !1, void 0, this),
                    r.not,
                    " not done",
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "span",
                {
                  class: "wait",
                  children: [
                    i(F, { n: "minus" }, void 0, !1, void 0, this),
                    r.wait,
                    " waiting",
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "span",
                { children: [R(n), " kg dyed"] },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function _o({ lots: p, tv: a }) {
  let o = Ki(null),
    r = Co(o),
    n = [],
    v = new Map();
  for (let d of p) {
    if (!v.has(d.mc)) v.set(d.mc, []), n.push(d.mc);
    v.get(d.mc).push(d);
  }
  for (let d of n) v.get(d).sort((h, l) => (h.batch || 0) - (l.batch || 0));
  let c = null;
  if (a && r.w > 0 && r.h > 0) {
    let d = Math.max(6, Math.round(r.w / 260)),
      h = Fo(n.length, r.w, r.h, d, 1.7),
      l = Math.max(10, Math.min(window.innerHeight * 0.034, h.s * 0.155));
    c = {
      gridTemplateColumns: `repeat(${h.c}, minmax(0, 1fr))`,
      gridAutoRows: `${Math.floor(h.th)}px`,
      gap: d + "px",
      fontSize: l + "px",
    };
  }
  return i(
    "div",
    {
      class: `lv-grid ${a ? "fit" : ""}`,
      ref: o,
      style: c,
      children: n.map((d) =>
        i(uo, { mc: d, lots: v.get(d) }, void 0, !1, void 0, this),
      ),
    },
    void 0,
    !1,
    void 0,
    this,
  );
}
function uo({ mc: p, lots: a }) {
  let o = a.find((f) => !f.closing) || null,
    r = a.filter(
      (f) => f.closing === "Done" || f.closing === "Part done",
    ).length,
    n = a.filter((f) => f.closing === "Not done"),
    v = a.filter((f) => f.closing === "Part done"),
    c = !o,
    d = o || a[a.length - 1],
    h = a.reduce((f, t) => f + (t.kg || 0), 0),
    l = a.map(
      (f) =>
        `B${f.batch} ${f.colour} - ${R(f.kg)} kg - ${Yp(f).t}${f.manualLot ? " - lot " + f.manualLot : ""}`,
    ).join(`
`);
  return i(
    "div",
    {
      class: `lv-tile ${c ? (n.length ? "end-bad" : v.length ? "end-part" : "end-ok") : ""} sh${d.seq || 3}`,
      title: l,
      children: [
        i(
          "div",
          {
            class: "lv-tile-h",
            children: [
              i(
                "span",
                { class: "lv-mc", children: p },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "span",
                { class: "lv-cnt", children: [r, "/", a.length] },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "lv-pips",
            children: a.map((f) =>
              i(
                "i",
                {
                  class: `pip ${Yp(f).k} ${f === o ? "now" : ""}`,
                  title: `B${f.batch} ${f.colour} - ${Yp(f).t}`,
                },
                void 0,
                !1,
                void 0,
                this,
              ),
            ),
          },
          void 0,
          !1,
          void 0,
          this,
        ),
        c
          ? i(
              "div",
              {
                class: "lv-now",
                children: [
                  n.length
                    ? i(
                        "div",
                        {
                          class: "lv-col bad",
                          children: [
                            i(F, { n: "x" }, void 0, !1, void 0, this),
                            i(
                              "span",
                              {
                                class: "ellipsis",
                                children: [n.length, " not done"],
                              },
                              void 0,
                              !0,
                              void 0,
                              this,
                            ),
                          ],
                        },
                        void 0,
                        !0,
                        void 0,
                        this,
                      )
                    : v.length
                      ? i(
                          "div",
                          {
                            class: "lv-col part",
                            children: [
                              i(F, { n: "half" }, void 0, !1, void 0, this),
                              i(
                                "span",
                                {
                                  class: "ellipsis",
                                  children: [v.length, " part done"],
                                },
                                void 0,
                                !0,
                                void 0,
                                this,
                              ),
                            ],
                          },
                          void 0,
                          !0,
                          void 0,
                          this,
                        )
                      : i(
                          "div",
                          {
                            class: "lv-col ok",
                            children: [
                              i(F, { n: "check" }, void 0, !1, void 0, this),
                              i(
                                "span",
                                { class: "ellipsis", children: "All done" },
                                void 0,
                                !1,
                                void 0,
                                this,
                              ),
                            ],
                          },
                          void 0,
                          !0,
                          void 0,
                          this,
                        ),
                  i(
                    "div",
                    {
                      class: "lv-meta",
                      children:
                        n.length || v.length
                          ? [...n, ...v]
                              .sort((f, t) => f.batch - t.batch)
                              .map((f) => `B${f.batch} ${f.colour}`)
                              .join(", ")
                          : `${a.length} ${a.length === 1 ? "batch" : "batches"} - ${R(h)} kg`,
                    },
                    void 0,
                    !1,
                    void 0,
                    this,
                  ),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            )
          : i(
              "div",
              {
                class: "lv-now",
                children: [
                  i(
                    "div",
                    {
                      class: "lv-col",
                      children: [
                        i(
                          "i",
                          { class: `sw sw${d.seq || 3}` },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                        i(
                          "span",
                          { class: "ellipsis", children: d.colour },
                          void 0,
                          !1,
                          void 0,
                          this,
                        ),
                      ],
                    },
                    void 0,
                    !0,
                    void 0,
                    this,
                  ),
                  i(
                    "div",
                    {
                      class: "lv-meta",
                      children: [
                        i(
                          "b",
                          { children: ["B", d.batch] },
                          void 0,
                          !0,
                          void 0,
                          this,
                        ),
                        " - ",
                        R(d.kg),
                        " kg",
                        d.manualLot ? " - " + d.manualLot : "",
                        d.kind === "carry"
                          ? " - carried"
                          : d.kind === "redye" || d.kind === "short"
                            ? " - re-dye"
                            : "",
                      ],
                    },
                    void 0,
                    !0,
                    void 0,
                    this,
                  ),
                ],
              },
              void 0,
              !0,
              void 0,
              this,
            ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
function Gr({ title: p, x: a, icon: o, what: r, today: n }) {
  if (!a)
    return i(
      "div",
      {
        class: "lv-card",
        children: [
          i(
            "div",
            {
              class: "lv-ct",
              children: [i(F, { n: o }, void 0, !1, void 0, this), p],
            },
            void 0,
            !0,
            void 0,
            this,
          ),
          i(
            "div",
            {
              class: "lv-muted",
              children: "No issued day for this stage yet.",
            },
            void 0,
            !1,
            void 0,
            this,
          ),
        ],
      },
      void 0,
      !0,
      void 0,
      this,
    );
  let v = a.counts,
    c = r === "lab",
    d = c ? v.lab : v.lots,
    h = c ? v.labOk : v.made,
    l = c ? v.labNot : v.short,
    f = c ? a.labBy : a.greigeBy,
    t = a.lots.filter((b) => (c ? b.labdip === "NEEDED" && !b.lab : !b.greige)),
    g = (n || ii()) > f && t.length > 0,
    m = Math.max(1, d);
  return i(
    "div",
    {
      class: `lv-card ${g ? "late" : ""}`,
      children: [
        i(
          "div",
          {
            class: "lv-ct",
            children: [
              i(F, { n: o }, void 0, !1, void 0, this),
              p,
              i(
                "span",
                { class: "lv-for", children: ["for ", I(a.day, "ddd dd-mmm")] },
                void 0,
                !0,
                void 0,
                this,
              ),
              g &&
                i(
                  "span",
                  { class: "lv-late", children: "LATE" },
                  void 0,
                  !1,
                  void 0,
                  this,
                ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "lv-nums",
            children: [
              i(
                "div",
                {
                  children: [
                    i(
                      "b",
                      {
                        children: [
                          h,
                          i(
                            "small",
                            { children: ["/", d] },
                            void 0,
                            !0,
                            void 0,
                            this,
                          ),
                        ],
                      },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                    i(
                      "span",
                      { children: c ? "lab dips OK" : "lots opened" },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  class: l ? "bad" : "",
                  children: [
                    i("b", { children: l }, void 0, !1, void 0, this),
                    i(
                      "span",
                      { children: c ? "not OK" : "greige short" },
                      void 0,
                      !1,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
              i(
                "div",
                {
                  children: [
                    i("b", { children: t.length }, void 0, !1, void 0, this),
                    i(
                      "span",
                      { children: ["to do - due ", I(f, "ddd")] },
                      void 0,
                      !0,
                      void 0,
                      this,
                    ),
                  ],
                },
                void 0,
                !0,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        i(
          "div",
          {
            class: "lv-bar thin",
            children: [
              i(
                "i",
                { class: "done", style: { width: (h / m) * 100 + "%" } },
                void 0,
                !1,
                void 0,
                this,
              ),
              i(
                "i",
                { class: "not", style: { width: (l / m) * 100 + "%" } },
                void 0,
                !1,
                void 0,
                this,
              ),
            ],
          },
          void 0,
          !0,
          void 0,
          this,
        ),
        t.length > 0 &&
          t.length <= 12 &&
          i(
            "div",
            {
              class: "lv-chips",
              children: t.map((b) =>
                i(
                  "span",
                  { children: [b.mc, " B", b.batch] },
                  void 0,
                  !0,
                  void 0,
                  this,
                ),
              ),
            },
            void 0,
            !1,
            void 0,
            this,
          ),
      ],
    },
    void 0,
    !0,
    void 0,
    this,
  );
}
// Rules page (Rule Maker): server-checked rules, revisions, read-only preview, search, bulk actions, archive.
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
                        row("Average machine load", "load", " %", !0),
                        row("Batches under 60% load", "below60", "", !1),
                        row("Batches on J-1 to J-6", "small", "", !1),
                        row("Orders finishing after delivery", "late", "", !1),
                        row("Days late, all orders together", "lateDays", "", !1),
                        row("Orders where only the Upper or the Backer has a day", "backerOpen", "", !1),
                        row("Days between Upper and Backer, all orders together", "backerGap", "", !1),
                        row("Batches without greige in stock", "noGreige", "", !1),
                      ],
                    }),
                  ],
                }),
              }),
              (p.machines || []).length > 0 && i("div", { class: "small mt8", children: ["Lots per machine (now -> with the change): ", p.machines.map((x) => x.mc + " " + x.before + " -> " + x.after + (x.loadBefore !== x.loadAfter ? ` (${x.loadBefore}% -> ${x.loadAfter}% full)` : "")).join(" | ")] }),
              p.match && i("div", { class: "small mt8", children: [i("b", { children: P(p.match.lines) }), " order lines and ", i("b", { children: P(p.match.lots) }), " lots follow this rule (", P(p.match.kg), " KG). Fabrics: ", p.match.fabrics.map((x) => x.fabric).join(", "), p.match.nFabrics > p.match.fabrics.length ? ` and ${p.match.nFabrics - p.match.fabrics.length} more` : ""] }),
              p.match && p.match.overlaps.length > 0 && i("ul", { class: "rule-warn", children: p.match.overlaps.map((x) => i("li", { children: `Rule ${x.no} also covers ${P(x.lines)} of these lines${x.same ? " and sets the same thing; the stricter one counts" : ""}: ${x.canon}` }, x.no)) }),
              p.commitments && (p.commitments.changed.length ? i("ul", { class: "rule-warn", children: p.commitments.changed.map((x) => i("li", { children: `Fixed or carried order ${x.orders} moves: ${x.before} -> ${x.after}` }, x.orders)) })
                : i("div", { class: "small mt8", children: "Fixed days and carried lots keep their day. Issued, running and dyed lots are never changed by a rule." })),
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
function Classes() {
  const toast=u(), confirm=vi(), revision=_r(true);
  return i(ClassificationPage,{request:L,toast,confirm,refresh:C,revision,Modal:Xi});
}
const RULE_TABS=[["rules","Rules"],["clubbing","Brand clubbing"],["classes","Order classification"]];
function RulesPage({user,route}) {
  const toast=u(), confirm=vi(), asked=route.q.get("tab"), tab=RULE_TABS.some(([id])=>id===asked)?asked:"rules";
  return i("div",{class:"rules-page",children:[
    i("div",{class:"toolbar",children:i(pi,{value:tab,options:RULE_TABS,onChange:id=>ci("/rules"+(id==="rules"?"":"?tab="+id))})}),
    tab==="rules"?i(Xr,{user}):tab==="clubbing"?i(ClubPolicies,{request:L,toast,confirm}):[i(Classes,{},"classes"),user.nathRoles?.some(role=>role==="admin"||role==="master")&&i(MarketCorrections,{},"market")]
  ]});
}
function Xr({ user: p }) {
  let a = u(),
    o = vi(),
    { data: r, error: readError, reload: readAgain } = B("/api/rules"),
    [n, v] = Z(() => { let w = ruleDraft; ruleDraft = ""; return w ? { start: w, key: 1 } : null; }),
    [c, d] = Z(!1),
    [q, setQ] = Z(""),
    [cat, setCat] = Z(""),
    [picked, setPicked] = Z([]),
    [flt, setFlt] = Z("all"),
    [pv, setPv] = Z(null),
    [arcOpen, setArcOpen] = Z(!1);
  if (!r) return i(T, { read: { error: readError, reload: readAgain } });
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
        (!cat || b.category === cat) &&
        (!qq || [b.text, b.canon, b.note, b.msg, "RULE " + b.no].some((x) => String(x || "").toUpperCase().includes(qq))),
    ),
    chosen = h.filter((b) => picked.includes(b.id)),
    bulk = async (op) => {
      if (op === "archive" && !(await o({ title: `Archive ${chosen.length} ${chosen.length === 1 ? "rule" : "rules"}?`, text: "The plan stops using them. They stay under Archived rules and can be restored.", danger: !0, yes: "Archive" }))) return;
      if (await f("/api/rules/bulk", { op, items: chosen.map((b) => ({ id: b.id, rev: b.rev })) }, `${chosen.length} ${chosen.length === 1 ? "rule" : "rules"} ${{ on: "switched on", off: "switched off", archive: "archived" }[op]}`)) setPicked([]);
    },
    chip = (k, label, nn) => i("button", { type: "button", class: "chip" + (flt === k ? " on" : ""), "aria-pressed": flt === k, onClick: () => setFlt(k), children: [label, " ", i("b", { children: nn })] }, k);
  return i("div", {
    children: [
      i("div", {
        class: "toolbar",
        children: [
          i("div", {
            class: "small ink2",
            style: { maxWidth: "820px" },
            children: [
              "A rule changes how matching orders are planned. Rules in use apply every time the plan is made. Issued and running lots never change.",
            ],
          }),
          i("div", { class: "grow" }),
          l && !n && i(U, { kind: "primary", icon: "plus", onClick: () => v({ start: "", key: Date.now() }), children: "New rule" }),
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
      l ? n && i(RuleEditor, { rule: n.id ? n : null, start: n.start || "", request: L, toast: a, refresh: C, onDone: () => v(null), Preview: Rpv, formatTime: gi }, n.id ? "e" + n.id + "." + n.rev : "n" + n.key) : i(V, { kind: "info", children: "Only a planner can change the rules." }),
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
            i("select", { class: "input", style: { maxWidth: "230px" }, value: cat, "aria-label": "Kind of rule", onChange: (e) => setCat(e.target.value), children: [i("option", { value: "", children: "Every kind" }), ...[...new Set(h.map((b) => b.category).filter(Boolean))].sort().map((x) => i("option", { value: x, children: x }, x))] }),
            l && chosen.length > 0 && i("div", { class: "row wrap gap8", role: "group", "aria-label": "Selected rules", children: [i("span", { class: "small", children: chosen.length + " selected" }), i(U, { size: "sm", disabled: c, onClick: () => bulk("on"), children: "Switch on" }), i(U, { size: "sm", disabled: c, onClick: () => bulk("off"), children: "Switch off" }), i(U, { size: "sm", disabled: c, onClick: () => bulk("archive"), children: "Archive" })] }),
          ],
        }),
      i("div", {
        class: "card mt12",
        children:
          h.length === 0
            ? i(S, { icon: "rules", title: "No rules yet", children: l ? "The plan follows the factory settings. Add a rule only for what must be different." : "The planner makes the rules." })
            : shown.length === 0
              ? i(S, { icon: "search", title: "No rule matches", children: "Change the search or the filter." })
              : i("div", {
                  class: "tablewrap",
                  children: i("table", {
                    class: "t rules-t",
                    children: [
                      i("thead", { children: i("tr", { children: [l && i("th", { class: "cb", children: i("input", { type: "checkbox", "aria-label": "Select all rules shown", checked: shown.every((b) => picked.includes(b.id)), onChange: (e) => setPicked(e.target.checked ? shown.map((b) => b.id) : []) }) }), i("th", { children: "No." }), i("th", { children: "On" }), i("th", { children: "Rule" }), i("th", { children: "Last plan" }), l && i("th", { children: i("span", { class: "sr-only", children: "Actions" }) })] }) }),
                      i("tbody", {
                        children: shown.map((b) => {
                          let w = h.indexOf(b);
                          return i("tr", {
                            class: !b.ok ? "row-flag" : !b.on ? "row-off" : "",
                            children: [
                              l && i("td", { class: "cb", children: i("input", { type: "checkbox", "aria-label": `Select rule ${b.no}`, checked: picked.includes(b.id), onChange: (e) => setPicked((x) => e.target.checked ? [...x, b.id] : x.filter((y) => y !== b.id)) }) }),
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
                                  b.category && i(M, { children: b.category }),
                                  b.text !== b.canon && i("div", { class: "small ink2", children: b.text }),
                                  b.ok ? i("div", { class: "bold rule-canon", children: b.canon }) : i("div", { class: "small crit-text", children: [i(F, { n: "alert" }), " Not understood: ", b.msg] }),
                                  hasWarn(b) && i("ul", { class: "rule-warn", children: b.warn.map((x, k) => i("li", { children: [i(F, { n: "alert" }), " ", x] }, k)) }),
                                  b.note && i("div", { class: "small muted", children: b.note }),
                                  (b.from || b.to) && i("div", { class: "small", children: [b.period === "later" ? "Starts later: " : b.period === "ended" ? "Ended: " : "In use: ", b.from ? di(b.from) : "always", " to ", b.to ? di(b.to) : "no end"] }),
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
                                    i(U, { size: "sm", kind: "ghost", title: "Start a new rule from this one", "aria-label": `Copy rule ${b.no}`, disabled: !b.ok, onClick: () => v({ start: b.text, key: Date.now() }), children: "Copy" }),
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
          children: ["Which rule counts: \"do not plan\" comes first. Of two maximum loads the lower one counts, of two minimum loads the higher one. Only machines that every rule allows are used. \"Own lot\" comes before \"dye together\". Two rules that cannot both be kept hold the order until one is changed. Rule numbers do not decide.", ` Rules revision ${rv || "-"}${prv && prv !== rv ? " (the last plan used " + prv + ")" : ""}.`],
        }),
    ],
  });
}

// 1.5.0 parallel run: the Excel planner stays the master; every day its workbook is taken over and both plans are compared
function Cmpv(c) {
  if (c === null || c === void 0 || c === "" || c === 0) return "-";
  if (typeof c === "number" && c > 40000 && c < 80000 && Math.floor(c) === c) return I(c, "dd-mmm");
  return String(c);
}
function Cmpx({ user: p }) {
  let a = u(),
    { data: r, reload: rl, error: readError } = B("/api/compare"),
    [f, sf] = Z(null),
    [bz, sbz] = Z(""),
    [tb, stb] = Z("lots"),
    g = p.role === "planner",
    go = async () => {
      if (!f) return a("Pick the Excel planner workbook first", "err");
      sbz("Comparing saved plans…");
      let K = await zi("/api/compare", f);
      sbz("");
      if (!K.ok) return a(K.error, "err", 12000);
      a(
        K.match
          ? "The app's plan is the same as the Excel planner's"
          : `${K.lotsDiff} lots and ${K.linesDiff} order lines come out differently`,
        K.match ? "ok" : "",
        9000,
      );
      rl(), C();
    };
  if (!r) return i(T, { read: { error: readError, reload: rl } });
  let c = r.last;
  return i("div", {
    class: "col gap16",
    style: { maxWidth: "1250px" },
    children: [
      i("div", {
        class: "card pad",
        children: [
          i("h2", { children: "Compare with the Excel planner" }),
          i("p", {
            class: "small ink2 mt8",
            children:
              "Compare the workbook’s saved Lot_List and Line_Status with the current draft or saved machine plan. No stock, settings, job cards or production records are replaced.",
          }),
          g &&
            i("div", {
              class: "row wrap gap8 mt12",
              children: [
                i("input", { type: "file", accept: ".xlsm,.xlsx", onChange: (W) => sf((W.target.files && W.target.files[0]) || null) }),
                i(U, { kind: "primary", icon: "play", onClick: go, disabled: !!bz || !f, children: bz || "Compare plans" }),
              ],
            }),
          g &&
            i("div", {
              class: "mt12",
              children: i(V, {
                kind: "info",
                children: "Read-only production comparison. Use reports generated from the same inputs and date for a meaningful result.",
              }),
            }),
        ],
      }),
      !c &&
        i(S, {
          icon: "data",
          title: "No comparison yet",
          children: "Generate a machine plan, then select the saved Excel workbook and compare.",
        }),
      c &&
        i("div", {
          class: "card pad",
          children: [
            i("div", {
              class: "row wrap gap12",
              children: [
                i("div", {
                  class: "grow",
                  children: [
                    i("div", { class: "small muted", children: `${c.file || "Excel planner"} - compared ${gi(c.at)} by ${c.by}` }),
                    i("h2", {
                      style: { fontSize: "21px" },
                      children: c.match ? "✔ Same plan as the Excel planner" : `${c.lotsDiff} lots and ${c.linesDiff} order lines differ`,
                    }),
                    i("div", { class: "small ink2 mt8", children: c.excelStamp || "" }),
                    i("div", {
                      class: "small ink2",
                      children: c.comparisonMode==="draft" ? `Draft machine plan - ${I(c.day,"dd-mmm-yyyy")}` : c.comparisonMode==="saved-plan"?`Saved plan #${c.planId} · ${I(c.day,"dd-mmm-yyyy")} · Excel run ${c.excelRun?I(c.excelRun,"dd-mmm-yyyy"):"unknown"}${c.planStale?" · saved plan needs refresh":""}`:`Historical comparison · ${I(c.day,"dd-mmm-yyyy")}`,
                    }),
                  ],
                }),
                i("div", {
                  class: "row wrap gap8",
                  children: [
                    !c.match && i(x, { href: "/api/compare.xlsx", children: "Download all differences" }),
                    i(M, { kind: c.lotsDiff ? "crit" : "good", children: `Lots: Excel ${c.excelLots} / app ${c.appLots} - ${c.lotsSame} the same` }),
                    i(M, { kind: c.linesDiff ? "crit" : "good", children: `Order lines: Excel ${c.excelLines} / app ${c.appLines} - ${c.linesSame} the same` }),
                  ],
                }),
              ],
            }),
            !c.match &&
              i("div", {
                class: "toolbar mt12",
                children: i(pi, {
                  value: tb,
                  onChange: stb,
                  options: [
                    ["lots", `Lots (${c.lotsDiff})`],
                    ["lines", `Order lines (${c.linesDiff})`],
                  ],
                }),
              }),
            !c.match && c.lotReasons &&
              i("div", { class: "row wrap gap8 mt8 small", children: (tb === "lots" ? c.lotReasons : c.lineReasons).slice(0, 12).map((d) => i("span", { class: "badge", children: [d.why, ": ", i("b", { children: P(d.n) })] }, d.why)) }),
            !c.match &&
              tb === "lots" &&
              i("div", {
                class: "tablewrap mt8",
                children: i("table", {
                  class: "t",
                  children: [
                    i("thead", {
                      children: i("tr", {
                        children: [i("th", { children: "Lot ref" }), i("th", { children: "Excel" }), i("th", { children: "App" }), i("th", { children: "What differs" })],
                      }),
                    }),
                    i("tbody", {
                      children: c.lotDiffs.map((d) =>
                        i("tr", {
                          children: [
                            i("td", { class: "nowrap bold", children: d.ref }),
                            i("td", {
                              class: "small",
                              children: d.excel ? `${d.excel.mc} - ${R(d.excel.kg)} kg - ${d.excel.colour} - ${d.excel.cust} - ${d.excel.ids}` : "not in the Excel plan",
                            }),
                            i("td", {
                              class: "small",
                              children: d.app ? `${d.app.mc} - ${R(d.app.kg)} kg - ${d.app.colour} - ${d.app.cust} - ${d.app.ids}` : "not in the app plan",
                            }),
                            i("td", {
                              class: "small",
                              children: [d.why && i("b", { children: d.why })].concat(d.fields.map((x) =>
                                i("div", { children: [i("b", { children: x.label }), `: Excel ${Cmpv(x.excel)} - app ${Cmpv(x.app)}`] }),
                              )),
                            }),
                          ],
                        }),
                      ),
                    }),
                  ],
                }),
              }),
            !c.match &&
              tb === "lines" &&
              i("div", {
                class: "tablewrap mt8",
                children: i("table", {
                  class: "t",
                  children: [
                    i("thead", {
                      children: i("tr", {
                        children: [
                          i("th", { children: "Order ID" }),
                          i("th", { children: "Customer / colour" }),
                          i("th", { children: "Excel" }),
                          i("th", { children: "App" }),
                          i("th", { children: "What differs" }),
                        ],
                      }),
                    }),
                    i("tbody", {
                      children: c.lineDiffs.map((d) => {
                        let x = d.excel || d.app;
                        return i("tr", {
                          children: [
                            i("td", { class: "nowrap bold", children: x.oid || "SO " + x.order }),
                            i("td", { class: "small", children: `${x.cust} - ${x.colour}` }),
                            i("td", { class: "small", children: d.excel ? `${d.excel.status} ${d.excel.refs || ""}` : "not in the Excel plan" }),
                            i("td", { class: "small", children: d.app ? `${d.app.status} ${d.app.refs || ""}` : "not in the app plan" }),
                            i("td", {
                              class: "small",
                              children: [d.why && i("b", { children: d.why })].concat(d.fields.map((y) =>
                                i("div", { children: [i("b", { children: y.label }), `: Excel ${Cmpv(y.excel)} - app ${Cmpv(y.app)}`] }),
                              )),
                            }),
                          ],
                        });
                      }),
                    }),
                  ],
                }),
              }),
            !c.match &&
              (c.more.lots > 0 || c.more.lines > 0) &&
              i("div", { class: "small muted mt8", children: `... and ${c.more.lots} more lots, ${c.more.lines} more order lines` }),
          ],
        }),
    ],
  });
}

// 1.5.2 greige stock: the stock report as imported - every row with its own columns, a find box; every role sees it
var gsTake = 300,
  gsEmpty = (v) => v === "" || v === null || v === void 0,
  gsTop = (v) =>
    gsEmpty(v)
      ? ""
      : typeof v === "number" && Number.isInteger(v) && v > 20000 && v < 80000
        ? I(v, "dd-mmm")
        : String(v).replace(/\s*\n\s*/g, " "),
  gsCell = (v, dt) =>
    gsEmpty(v)
      ? ""
      : typeof v === "number"
        ? dt && v > 20000 && v < 80000
          ? I(Math.floor(v), "dd-mmm-yy")
          : Math.abs(v) < 5e-7
            ? "0"
            : P(v, Number.isInteger(v) ? 0 : 2)
        : String(v);
function Gstock(props) {
  if(!nathSession)return i(LegacyGstock,props);
  return i("section",{class:"card bd col gap12",children:[i("h3",{children:"Greige Stock"}),i("div",{class:"small muted",children:"Inventory is maintained in NathColor. Planning data is synchronized from Planning Data."}),i("div",{class:"row wrap gap8",children:[i("a",{class:"btn primary",href:"/stock/greige",target:"_top",children:"Open Greige Stock"}),props.user.role==="planner"&&i("a",{class:"btn outline",href:"#/nath",children:"Planning Data"})]})]});
}
function LegacyGstock({ user: p }) {
  let a = u(),
    { data: o, reload: r, error: readError } = B("/api/greige/stock"),
    [n, v] = Z(""),
    [c, d] = Z("all"),
    [h, l] = Z(gsTake),
    [f, t] = Z("");
  if ((s(() => l(gsTake), [n, c]), !o)) return i(T, { read: { error: readError, reload: r } });
  let g = p.role === "planner" || p.role === "greige",
    m = async (e) => {
      for (let k of e) {
        t("Reading " + k.name + "...");
        let $ = await zi("/api/import", k);
        if ($.ok && $.kind === "G")
          a(
            `Stock report ${$.name}${$.sheet ? ` (sheet ${$.sheet})` : ""}: ${P($.items)} items, ${R($.totalKg)} kg${$.erpNames ? `, ${P($.erpNames)} with ERP name` : ""}${$.released ? ` - ${$.released} order line(s) on hold released` : ""}`,
            "ok",
            8000,
          );
        else if ($.ok) a(`${$.label}: ${$.name} imported (not a stock report).`, "", 8000);
        else a($.error, "err", 1e4);
      }
      t(""), C(), r();
    },
    top = i("div", {
      class: `grid ${g ? "g2" : ""} gs-headrow`,
      children: [
        i($p, { rep: o.report, user: p }),
        g && (nathSession ? i(NathStock, { user: p, reload: r, upload: i(Ii, { label: "New greige stock report (.xlsx)", multiple: !1, onFiles: m, busy: f }) })
          : i(Ii, { label: "New greige stock report (.xlsx)", multiple: !1, onFiles: m, busy: f })),
      ],
    });
  if (!o.report) return i("div", { class: "col gap16", children: [top] });
  let w = o.head,
    J = o.group || [],
    K = o.kgCol,
    Q = o.fabricCol,
    dt = w.map((e) => /DATE/i.test(String(e))),
    nc = w.map((e, j) => {
      let a1 = 0,
        b1 = 0;
      for (let q of o.rows) gsEmpty(q[j]) || (typeof q[j] == "number" ? a1++ : b1++);
      return a1 > 0 && a1 >= b1;
    }),
    q = n.trim().toUpperCase(),
    rows = o.rows.filter(
      (e) => (c === "all" || Number(e[K]) > 0) && (!q || e.join(" ").toUpperCase().includes(q)),
    ),
    tot = (e) => Q >= 0 && /^\s*(GRAND\s+)?TOTAL\b/i.test(String(e[Q] || "")),
    sp = [];
  // the row above the headings (e.g. the dates over RECD / ISSUED): a label spans the empty cells after it
  if (J.some((e) => !gsEmpty(e)))
    for (let j = 0; j < w.length; j++) {
      if (j === 0 || gsEmpty(J[j])) {
        sp.push({ t: gsTop(J[j]), n: 1, j });
        continue;
      }
      let k2 = j + 1;
      while (k2 < w.length && gsEmpty(J[k2])) k2++;
      sp.push({ t: gsTop(J[j]), n: k2 - j, j }), (j = k2 - 1);
    }
  return i("div", {
    class: "col gap16",
    children: [
      top,
      i("div", {
        class: "card gs-card",
        children: [
          i("div", {
            class: "hd",
            children: [
              i("div", {
                class: "grow",
                children: [
                  i("h3", { children: "Stock report as imported" }),
                  i("div", {
                    class: "small muted",
                    children: [
                      P(o.rows.length),
                      " rows · ",
                      w.length,
                      " columns",
                      K >= 0 ? ` · stock (kg) column: ${String(w[K]).replace(/\s*\n\s*/g, " ")}` : "",
                    ],
                  }),
                ],
              }),
              i("div", {
                class: "search",
                children: [
                  i(F, { n: "search" }),
                  i("input", {
                    placeholder: "Find fabric, location, any value...",
                    value: n,
                    onInput: (e) => v(e.target.value),
                    "aria-label": "Find in the stock report",
                  }),
                ],
              }),
              K >= 0 &&
                i(pi, {
                  value: c,
                  onChange: d,
                  options: [
                    ["all", "All rows"],
                    ["stock", "In stock"],
                  ],
                }),
            ],
          }),
          i("div", {
            class: "bd",
            children: [
              o.title.length > 0 && i("div", { class: "small muted mb8", children: o.title.join(" · ") }),
              rows.length === 0
                ? i(S, { icon: "search", title: "Nothing found", children: q ? `No row has "${n.trim()}".` : "No row has stock." })
                : i("div", {
                    class: "tablewrap gs-wrap",
                    children: i("table", {
                      class: "t gs-t",
                      children: [
                        i("thead", {
                          children: [
                            sp.length > 0 &&
                              i("tr", {
                                class: "gs-top",
                                children: sp.map((e) =>
                                  i("th", {
                                    colSpan: e.n,
                                    class: `${e.j === 0 ? "fix" : ""} ${e.n > 1 ? "grp" : ""} ${e.t ? "" : "nolab"}`,
                                    children: e.t,
                                  }),
                                ),
                              }),
                            i("tr", {
                              children: w.map((e, j) =>
                                i("th", {
                                  class: `${j === 0 ? "fix" : ""} ${j === K ? "kg" : ""} ${nc[j] ? "n" : ""}`,
                                  children: String(e).replace(/\s*\n\s*/g, " ") || " ",
                                }),
                              ),
                            }),
                          ],
                        }),
                        i("tbody", {
                          children: rows.slice(0, h).map((e) =>
                            i("tr", {
                              class: tot(e) ? "gs-tot" : "",
                              children: e.map((y, j) =>
                                i("td", {
                                  class: `${j === 0 ? "fix" : ""} ${j === K ? "kg" : ""} ${typeof y == "number" ? "n" : ""} ${y === 0 ? "z" : ""}`,
                                  title: j === 0 || (typeof y == "string" && y.length > 26) ? String(y) : void 0,
                                  children: gsCell(y, dt[j]),
                                }),
                              ),
                            }),
                          ),
                        }),
                      ],
                    }),
                  }),
              rows.length > 0 &&
                i("div", {
                  class: "row wrap gap8 mt12 small muted",
                  children: [
                    i("span", { children: ["Showing ", P(Math.min(h, rows.length)), " of ", P(rows.length), " rows"] }),
                    rows.length > h && i(U, { size: "sm", onClick: () => l(h + gsTake), children: `Show ${gsTake} more` }),
                    rows.length > h && i(U, { size: "sm", kind: "ghost", onClick: () => l(rows.length), children: "Show all" }),
                  ],
                }),
            ],
          }),
        ],
      }),
    ],
  });
}

// ================================================================ NathColor (the planner inside NathColor)
function nathMode(x) {
  nathSession = x;
  for(const groups of Object.values(Ir))for(const group of groups)group[1]=group[1].filter(page=>page!=="stock");
  for(const role of Object.keys(Eo))Eo[role]=Eo[role].filter(page=>page!=="stock");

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
  dispatch: "/imports/dispatch", "u2-stock": "/imports/greige-stock-u2",
};
function nathT(iso) {
  if (!iso) return "never";
  let d = new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }) + " " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}
function NathLogin({ nath: x }) {
  let url = (x.login || "/login") + "?next=" + encodeURIComponent(location.pathname + location.search);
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
          p.role === "planner" && i(U, { kind: "primary", icon: "repeat", onClick: go, disabled: !!v, children: v || "Sync NathColor" }),
          i("a", { class: "btn primary", href: "/imports/pendency", children: "Upload Pendency" }),
        ],
      }),
    ],
  });
}
// the 'NathColor data' page
function DraftMachinePage() {
  const {data:physical}=B("/api/machine-status",[]);
  const {data:demand,loading,error,reload}=B("/api/nath/pendency/saved-forecast",[],{live:false});
  const [selected,setDemandDay]=Z(0);
  const [machine,setMachine]=Z("");
  const [holdIds,setHoldIds]=Z(null);
  const actions=useMachineActions(reload);
  const days=demand?.days||[], demandDay=Math.min(Math.max(0,selected),Math.max(0,days.length-1)), day=days[demandDay];
  if(loading)return i(T,{});
  if(!demand?.ok)return i("section",{class:"card bd col gap12 machine-workspace",children:[i("h3",{children:"No machine plan available"}),i("div",{class:"small muted",children:error||"Upload Full Order Pendency to generate a machine plan."}),i("div",{class:"row wrap gap8",children:[i("a",{class:"btn primary",href:"#/nath",children:"Planning Data"}),i(U,{kind:"outline",onClick:reload,children:"Retry"})]})]});
  const rows=day?.rows||[], selectedMachine=rows.some(m=>m.mc===machine)?machine:"";
  const visible=selectedMachine?rows.filter(m=>m.mc===selectedMachine):rows;
  return i("section",{class:"card machine-workspace draft-machine-view col gap12",children:[
    i("header",{class:"machine-heading",children:[i("div",{class:"grow",children:[i("h2",{children:"Draft Machine Plan"}),i("div",{class:"small muted",children:demand.reportDate?`ERP report: ${demand.reportDate}`:"ERP report date unavailable"})]}),demand.hasSavedPlan&&i("a",{class:"btn outline",href:"#/machine",children:"Saved production plan"})]}),
    i("div",{class:"clean-alert",role:"status",children:[i(F,{n:"alert"}),i("div",{class:"grow",children:[i("strong",{children:"Production release pending"}),i("div",{class:"small",children:compactStockMessage(demand.productionReason)||"Verify stock and existing work before issue."}),demand.productionReason&&compactStockMessage(demand.productionReason)!==demand.productionReason&&i("details",{class:"clean-details",children:[i("summary",{children:"Details"}),i("div",{class:"small",children:demand.productionReason})]})]}),i("a",{class:"btn outline small",href:demand.productionAction?.kind==="closing"?"#/closings":demand.productionAction?.kind==="opening"?"/imports/job-cards-opening":demand.productionAction?.kind==="stock"?"/imports/greige-stock-u2":"#/nath",children:demand.productionAction?.kind==="closing"?"Complete closing":demand.productionAction?.kind==="opening"?"Update Job Cards":demand.productionAction?.kind==="stock"?"Update Stock":"Review planning data"})]}),
    i(PlannerMachineStatus,{physical}),
    i("div",{class:"quick-metrics",children:[["Orders",demand.orders],["Fresh demand rows",demand.positive],["Forecast lots",demand.plannedLots],["Forecast KG",demand.plannedKg]].map(([label,value])=>i("div",{children:[i("div",{class:"small muted",children:label}),i("strong",{children:P(value??0)})]},label))}),
    i("div",{class:"small muted",children:`${P(demand.open)} orders with open Job Cards · ${P(demand.reviewCount)} to check · ${P(demand.excludedCount)} need no dyeing · ${P(demand.unallocated)} lots waiting for a machine`}),
    !!(demand.reviewCount||demand.excludedCount)&&i("details",{class:"machine-review",children:[i("summary",{children:"Order review"}),i("div",{class:"row wrap gap8",children:[...Object.entries(demand.reviewCategories||{}).map(([label,count])=>i("span",{class:"small",children:`${label} (${P(count)})`},label)),i(x,{href:"/api/nath/pendency/exceptions.xlsx",children:"Download review"})]}),demand.reviewCount>demand.review.length&&i("div",{class:"small muted",children:`Showing ${demand.review.length} of ${demand.reviewCount} orders to check.`}),i("div",{class:"tablewrap direct-exception-table",tabIndex:0,"aria-label":"Order exceptions",children:i("table",{class:"t",children:[i("thead",{children:i("tr",{children:["Order ID","Fabric","Qty","Reason"].map(h=>i("th",{scope:"col",children:h},h))})}),i("tbody",{children:demand.review.map((e,j)=>i("tr",{children:[e.orderId,e.fabric,e.quantity==null?"—":P(e.quantity)+" "+e.uom,e.reason].map((v,k)=>i("td",{children:String(v??"")},k))},j))})]})})]}),
    demand.totalDays>days.length&&i("div",{class:"small muted",children:`Showing first ${days.length} of ${demand.totalDays} forecast days.`}),
    i(HeldBatches,{plan:demand,...actions}),
    holdIds&&i(Hi,{ids:holdIds,onClose:()=>setHoldIds(null),onDone:reload}),
    !day&&i("div",{class:"small muted",children:"No lots can be planned in this draft."}),
    day&&i("div",{class:"col gap12",children:[
      i("div",{class:"machine-toolbar",children:[i("div",{class:"machine-date-controls",children:[i(U,{kind:"outline",disabled:demandDay===0,onClick:()=>setDemandDay(demandDay-1),children:"Previous"}),i("select",{class:"input","aria-label":"Forecast date",value:String(demandDay),onChange:e=>setDemandDay(Number(e.target.value)),children:days.map((d,j)=>i("option",{value:String(j),children:d.label},j))}),i(U,{kind:"outline",disabled:demandDay>=days.length-1,onClick:()=>setDemandDay(demandDay+1),children:"Next"})]}),i("select",{class:"input machine-filter","aria-label":"Filter machines",value:selectedMachine,onChange:e=>setMachine(e.target.value),children:[i("option",{value:"",children:"All machines"}),...rows.map(m=>i("option",{value:m.mc,children:m.mc},m.mc))]})]}),
      i("div",{class:"machine-day-summary",children:[i("strong",{children:day.label}),i("span",{children:`${P(day.lots??rows.reduce((n,m)=>n+m.cells.filter(c=>c.kind==="lot").length,0))} lots · ${P(day.kg??rows.reduce((n,m)=>n+(m.kg||0),0))} KG`})]}),
      i("div",{class:"tablewrap machine-table-scroll",tabIndex:0,"aria-label":"Draft machine schedule",children:i("table",{class:"t quick-machine responsive-machine-grid",children:[i("thead",{children:i("tr",{children:["Machine",...Array.from({length:day.maxB},(_,j)=>"Batch "+(j+1)),"KG"].map(h=>i("th",{scope:"col",children:h},h))})}),i("tbody",{children:visible.map(m=>i("tr",{children:[i("td",{class:"machine-name",children:[i("strong",{children:m.mc}),m.cap&&i("span",{class:"small muted",children:P(m.cap)+" KG capacity"})]}),...m.cells.map((cell,j)=>i("td",{"data-label":"Batch "+(j+1),class:cell.kind==="none"?"machine-none":"machine-batch",children:cell.kind==="lot"?i("div",{class:"machine-lot col gap4",children:[i("b",{children:cell.colour+" · "+P(cell.kg)+" KG"}),i("span",{children:cell.fabric}),i("span",{class:"small muted",children:cell.ids})],...(cell.isBk||!cell.oids?.length?{}:{role:"button",tabIndex:0,title:"Hold order lines",
  onClick:()=>setHoldIds(cell.oids),onKeyDown:e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setHoldIds(cell.oids);}}})}):i("span",{class:"machine-slot-state",children:String(cell.text??"").replace(/^FREE/i,"Unallocated")})},j)),i("td",{class:"machine-total","data-label":"Total KG",children:P(m.kg)})]},m.mc))})]})})
    ]})
  ]});
}
function ClubReviewPanel({data,reload}) {
  const review=data.clubReview, toast=u(), ask=vi();
  const [query,setQuery]=Z(""),[results,setResults]=Z([]),[selected,setSelected]=Z({}),[preview,setPreview]=Z(null),[busy,setBusy]=Z(false),[error,setError]=Z("");
  const call=async(body)=>{setBusy(true);setError("");try{const r=await L("/api/nath/pendency/clubs",body);if(!r.ok){const affected=(r.affected||r.details||[]).map(x=>[x.orderId,x.jobCardNo||x.jobCards?.join(", "),x.lot].filter(Boolean).join(" / ")).filter(Boolean);setError([r.error,r.action,affected.length?affected.join(" · "):""].filter(Boolean).join(" "));return null;}return r;}catch(e){setError(e.message);return null;}finally{setBusy(false);}};
  const confirm=async(c)=>{if(!await ask({title:"Confirm this batch?",text:"Confirm only if all selected Job Cards physically run in the same dye bath, with compatible material, shade, recipe and process. Original ERP allocations remain separate. Continue?",yes:"Confirm batch"}))return;
    const r=await call({action:"confirm",members:c.members,signature:c.signature,attestation:"physical-batch-verified-v1"});if(r){setPreview(null);setSelected({});toast(r.unchanged?"Batch already saved.":"Batch saved. Waiting for a machine slot.","ok");C();await reload();}};
  const revoke=async(c)=>{if(!await ask({title:"Remove the verified grouping?",text:"Already issued groups cannot be changed.",yes:"Remove grouping"}))return;const r=await call({action:"revoke",signature:c.signature});if(r){C();await reload();}};
  const approved=new Set((review?.approvals||[]).map(a=>a.signature));
  const rows=c=>i("div",{class:"tablewrap",children:i("table",{class:"t",children:[i("thead",{children:i("tr",{children:["Job Card","Order ID","Manual Lot","Fabric","Colour","KG","Job Card date"].map(h=>i("th",{children:h},h))})}),i("tbody",{children:c.rows.map((r,j)=>i("tr",{children:[r.jobCards.join(", "),r.orderId,r.lot,r.fabric,r.colour,r.kg,r.date?new Date((r.date-25569)*86400000).toISOString().slice(0,10):"Unknown"].map((v,k)=>i("td",{children:String(v??"")},k))},j))})]})});
  const status=(c,active)=>{
    const allocation=c.scheduling, fit=allocation?.machineFit||c.machineFit;
    const labels={scheduled:"Scheduled", "awaiting-allocation":"Awaiting Allocation",held:"On hold",review:"Needs review",committed:"Production committed"};
    const slot=allocation?.nextSlot;
    return i("div",{class:"col gap8",children:[
      i("div",{class:"small",children:active?"Clubbing confirmed":"Compatibility review"}),
      allocation&&i("strong",{children:labels[allocation.state]||"Allocation review"}),
      allocation?.reason&&i("div",{class:"small",children:allocation.code==="CLUB_NO_FREE_SLOT"?"No suitable machine is free.":allocation.reason}),
      allocation?.details?.filter(x=>x.orderId&&(x.reasons?.length||x.reason)).map(x=>i("div",{class:"small muted",children:`Order ${x.orderId} · ${x.reasons?.join(" · ")||x.reason}`},x.orderId)),
      slot&&i("span",{class:"small",children:`${active&&allocation.state==="scheduled"?"Machine slot":"Next available slot"} · ${I(slot.day,"ddd dd-mmm-yyyy")} · ${slot.machine} · Batch ${slot.batch}`}),
      fit&&i("div",{class:"small muted",children:fit.eligible.length?`${fit.provisional?"Preliminary machine fit":"Eligible machines"} · ${fit.eligible.join(", ")}`:"No eligible machine under the current checks"}),
      fit?.machines?.length>0&&i("details",{children:[
        i("summary",{class:"small",children:"Machine eligibility"}),
        ...fit.machines.map(m=>i("div",{class:"small muted",children:`${m.machine} · ${m.capacity} KG · ${m.reasons.join(" · ")||m.availability||"Fits"}`},m.machine))
      ]}),
      active&&allocation?.state!=="committed"&&i("a",{class:"btn ghost small",href:"#/machine",children:allocation?.nextSlot?"View Batch":"Find Slot"})
    ]});
  };
  const card=(c,active=false)=>i("div",{class:"batch-conflict-card col gap8",children:[
    i("strong",{children:`${c.display} · ${c.fabric} · ${c.colour} · ${c.kg} KG`}),rows(c),status(c,active),
    c.evidence&&(c.evidence.schedule?.length||c.evidence.recipe?.length)?i("details",{children:[i("summary",{children:"ERP schedule and chemical request details"}),...((c.evidence.schedule||[]).map((r,j)=>i("div",{class:"small muted",children:`JC ${r.jobCard} · schedule ${r.schedule} · scheduled Jet ${r.jet||"—"} · ${r.lot||""}`},"s"+j))),...((c.evidence.recipe||[]).map((r,j)=>i("div",{class:"small muted",children:`JC ${r.jobCard} · chemical request Jet ${r.jet||"—"} · register ${r.register||"—"} · page ${r.page||"—"}`},"r"+j)))]}):null,
    active&&c.valid===false&&i(V,{kind:"warn",children:c.reason||"Approval needs review."}),
    !active&&i("div",{class:"small muted",children:"Confirm the shared physical bath, recipe, process and temperature from the Job Cards."}),
    !(active&&c.scheduling?.state==="committed")&&i(U,{kind:"outline",disabled:busy,
      onClick:async()=>{
        if(active){await revoke(c);return;}
        if(c.scheduling){await confirm(c);return;}
        const result=await call({action:"preview",members:c.members});
        if(result)setPreview(result.candidate);
      },children:active?"Remove grouping":c.scheduling?"Confirm clubbing":"Review compatibility"})
  ]},c.signature);
  return i("details",{class:"opening-review",children:[i("summary",{children:`Job Card clubbing · ${(review?.candidates||[]).filter(c=>!approved.has(c.signature)).length} suggested`}),i("div",{class:"col gap8",children:[
    i("div",{class:"small muted",children:`Matching fabric and exact colour suggest a group. Different lot families require Job Card dates within ${review?.policy?.days??3} days and lot bases within ${review?.policy?.rootGap??100}.`}),
    review?.productionError&&review.productionError!==data.readiness?.openingError&&i(V,{kind:"warn",children:review.productionError}),
    error&&i(V,{kind:"warn",children:error}),
    preview&&card(preview),
    ...(review?.conflicts||[]).map(c=>i("div",{class:"batch-conflict-card col gap8",children:[i("strong",{children:`Manual Lot ${c.ref} — conflicting source labels`}),i(V,{kind:"warn",children:c.reason}),rows(c)]},c.ref)),
    ...(review?.candidates||[]).filter(c=>!approved.has(c.signature)).map(c=>card(c)),
    ...(review?.approvals||[]).map(c=>card(c,true)),
    i("details",{children:[i("summary",{children:"Find compatible Job Cards (same or different Manual Lots)"}),i("div",{class:"col gap8",children:[
      i("div",{class:"row gap8 wrap",children:[i("input",{class:"input",placeholder:"Job Card, Order ID or Manual Lot",value:query,onChange:e=>setQuery(e.target.value)}),i(U,{kind:"outline",disabled:busy||!query.trim(),onClick:async()=>{const r=await call({action:"search",query});if(r)setResults(r.batches||[]);},children:"Find"})]}),
      ...results.map(b=>i("label",{class:"row gap8",children:[i("input",{type:"checkbox",checked:!!selected[b.id],onChange:e=>{setSelected(old=>{const n={...old};if(e.target.checked)n[b.id]=b;else delete n[b.id];return n;});setPreview(null);}}),i("span",{children:`${b.rows.flatMap(r=>r.jobCards).join(", ")} · ${b.refs.join(", ")} · ${b.rows[0]?.fabric} · ${b.rows[0]?.colour} · ${b.rows.reduce((n,r)=>n+r.kg,0)} KG`})]},b.id)),
      i("div",{class:"small",children:`${Object.keys(selected).length} member batches selected`}),
      ...Object.values(selected).map(b=>i("div",{class:"row gap8",children:[i("span",{class:"grow",children:`${b.rows.flatMap(r=>r.jobCards).join(", ")} · ${b.refs.join(", ")}`}),i(U,{kind:"ghost",onClick:()=>{setSelected(old=>{const n={...old};delete n[b.id];return n;});setPreview(null);},children:"Remove"})]},b.id)),
      i(U,{kind:"outline",disabled:busy||Object.keys(selected).length<2,onClick:async()=>{const r=await call({action:"preview",members:Object.keys(selected)});if(r)setPreview(r.candidate);},children:"Preview selected batch"})
    ]})]})
  ]})]});
}
function PlanningSetupPanel({data,reload}) {
  const toast=u(),[busy,setBusy]=Z(""),[error,setError]=Z("");
  const ready=data.readiness||{}, review=data.openingReview, direct=data.ordersFrom==="upload"||data.ordersFrom==null;
  const scope=data.capacityScope, approval=data.capacityApproval, capacityActive=ready.openingMode==="capacity";
  const [capacityEvidence,setCapacityEvidence]=Z("");
  const saveCapacity=async(revoke=false)=>{
    if(busy||(!revoke&&(!scope||!ready.pendency)))return;
    if(!revoke&&capacityEvidence.trim().length<15)return;
    setBusy("capacity");setError("");
    try{const q=await L("/api/nath/pendency/capacity",revoke?{revoke:true}:{scope:scope.fingerprint,evidence:capacityEvidence.trim(),exclusive:true});if(!q.ok)throw new Error(q.error);toast(revoke?"Capacity approval removed.":"Machine pool approved. Generate / Re-plan next.","ok");C();await reload();if(!revoke)ci("/nath");}catch(e){setError(e.message);}finally{setBusy("");}
  };
  return i("section",{class:"card bd col gap12 erp-planning-setup",children:[
      i("div",{class:"setup-heading",children:[i("h3",{children:"Review existing production"}),i("a",{class:"btn outline",href:"#/nath",children:"Back to Planning Data"})]}),
      error&&i(V,{kind:"warn",children:error}),
      direct&&i(ClubReviewPanel,{data,reload}),
      ready.error&&!review&&i(V,{kind:"warn",children:ready.error}),
      direct&&review&&!capacityActive&&i("div",{class:"review-remedy",children:[
        i("h4",{children:review.materialConflictCount?"Review conflicting batch materials":"Review existing production inputs"}),
        i("div",{class:"small",children:"Use reports of the same unit. Pendency gives the new quantity to dye. Open Job Cards give the lots already in production."}),
        i("div",{class:"review-counts",children:[["Existing-only orders (detected)",review.coverage?.existingOnly??review.coverage?.orphan],["Batch material conflicts",review.materialConflictCount],["Existing-only rows needing data",review.coverage?.outsideReview],["Combined rows accepted",review.acceptedCombinedCount],["Unrecognized lot rows",review.combinedCount],["Missing references",review.coverage?.missing],["Status conflicts",review.coverage?.conflicts]].map(([name,count])=>i("div",{class:"review-count",children:[i("strong",{children:count==null?"—":P(count)}),i("span",{class:"small muted",children:name})]},name))}),
        review.materialConflictCount>0&&i("div",{class:"col gap8 batch-material-review",children:[
          i("div",{class:"small",children:"The same Job Card and lot show different material in the ERP. Correct the Job Card in the ERP, then upload the report again."}),
          ...(review.materialConflicts||[]).map(g=>i("div",{class:"batch-conflict-card",children:[
            i("strong",{children:`Lot ${g.lot} · ${g.fabricConflict&&g.colourConflict?"Fabric and colour":g.fabricConflict?"Fabric":"Colour"} mismatch`}),
            i("div",{class:"tablewrap",children:i("table",{class:"batch-review-table",children:[i("thead",{children:i("tr",{children:["Job Card","Order ID","ERP Lot","Fabric","Colour","KG"].map(h=>i("th",{children:h},h))})}),i("tbody",{children:g.rows.map((r,j)=>i("tr",{children:[r.jobCard,r.orderId,r.lot,r.fabric||"Missing",r.colour||"Missing",r.kg].map((v,k)=>i("td",{children:v},k))},j))})]})}),
            g.rowCount>g.rows.length&&i("div",{class:"small muted",children:`Showing ${g.rows.length} of ${g.rowCount} allocations; check all rows in ERP.`})
          ]},g.lot)),review.materialConflictCount>(review.materialConflicts||[]).length&&i("div",{class:"small muted",children:"Additional conflicts exist. Review the remaining ERP rows after correcting these."})
        ]}),
        i("div",{class:"row wrap gap8",children:[!review.materialConflictCount&&i("a",{class:"btn outline",href:"#/nath",children:"Upload complete Pendency"}),i("a",{class:"btn primary",href:"/imports/job-cards-opening",target:"_top",children:"Update Open Job Cards"})]})
      ]}),
      direct&&(ready.isolatedCapacityEligible||capacityActive)&&i("details",{class:"opening-review capacity-setup",open:!review&&!capacityActive&&!ready.opening,children:[
        i("summary",{children:capacityActive?"Production capacity · approved":ready.opening?"Production capacity · reconciled":"Alternative: supervisor-cleared capacity"}),
        i("div",{class:"col gap8",children:[
          capacityActive&&i("div",{class:"small",children:`Approved by ${approval?.by||"planner"}. Use only cleared slots and net available stock.`}),
          scope&&i("details",{children:[i("summary",{class:"small",children:`${scope.unit} · ${scope.slots??""} available batches/day · ${(scope.machines||[]).length} machines`}),i("div",{class:"small muted",children:(scope.machines||[]).join(", ")})]}),
          !capacityActive&&i("div",{class:"small muted",children:!ready.pendency?"Upload the latest available Pendency before confirming capacity.":"Only use this if outside production is already reserved and stock is net available. Do not use to bypass unresolved work."}),
          !capacityActive&&i("a",{class:"btn outline small",href:"#/settings",children:"Review machine reservations"}),
          capacityActive?i(U,{kind:"ghost",disabled:!!busy,onClick:()=>saveCapacity(true),children:"Revoke capacity approval"}):ready.pendency&&scope&&i("div",{class:"col gap8",children:[
            i("label",{class:"col gap4 small",children:["Supervisor clearance reference",i("input",{class:"input",value:capacityEvidence,maxLength:500,onChange:e=>setCapacityEvidence(e.currentTarget.value)})]}),
            i(U,{kind:"outline",disabled:!!busy||capacityEvidence.trim().length<15,onClick:()=>saveCapacity(),children:"Confirm supervisor-cleared capacity"})
          ]})
        ]})
      ]}),
      direct&&review&&!capacityActive&&i("details",{class:"opening-review",children:[
        i("summary",{children:"Job Card exception details"}),
        review.error!==ready.error&&i("div",{class:"small muted",children:review.error||"Review imported ERP data."}),
        Number(review.sourceRows)>0&&i("div",{class:"quick-metrics",children:[["Rows",review.sourceRows],["Unrecognized lot rows",review.combinedCount],["Missing refs",review.coverage?.missing],["Existing-only orders",review.coverage?.orphan],["Status conflicts",review.coverage?.conflicts]].map(([label,value])=>i("div",{children:[i("div",{class:"small muted",children:label}),i("strong",{children:value==null?"—":P(value)})]},label))}),
        !!review.combined?.length&&i("div",{class:"small",children:(review.combined||[]).map(r=>r.orderId+" / "+r.lot+" / "+r.kg+" KG").join("; ")}),
        !!review.closureHints?.length&&i("details",{children:[i("summary",{children:"Earlier closures (view only)"}),...review.closureHints.map(h=>i("div",{class:"small muted",children:`Order ${h.orderId} / ${h.lot}: ${h.evidence.map(e=>`JC ${e.jobCard} · ${e.status} · ${e.kg} KG`).join("; ")}`},h.orderId+"/"+h.lot))]}),
        !!review.missingDetails?.length&&i("div",{class:"small muted",children:"Missing refs: "+(review.missingDetails||[]).map(x=>x.orderId+" / "+x.lot).join(", ")}),
        !!review.orphanDetails?.length&&i("div",{class:"small muted",children:"Existing-only order IDs (first "+review.orphanDetails.length+" of "+(review.coverage?.orphan??review.orphanDetails.length)+"): "+(review.orphanDetails||[]).join(", ")}),
        !!review.conflictDetails?.length&&i("div",{class:"small muted",children:"Status conflicts: "+(review.conflictDetails||[]).map(x=>x.orderId+" / "+x.lot).join(", ")})
      ]})
    ]});
}
function DepartmentFileBack({kind,day=0,reload}) {
  const [busy,setBusy]=Z(false),[message,setMessage]=Z(""),[problems,setProblems]=Z([]),[error,setError]=Z("");
  const saving=Ki(false),url="/api/file-back/"+kind+(day?"/"+day:"");
  const work=async (files,operation)=>{
    if(saving.current||files?.length!==1)return;
    saving.current=true;setBusy(true);setMessage("");setError("");setProblems([]);
    try{await operation(files[0]);}
    catch(e){setError(plainMessage(e.message,"Could not process the workbook. Check the file and try again."));}
    finally{saving.current=false;setBusy(false);}
  };
  const upload=files=>work(files,async file=>{
    const result=await zi(url,file);
    if(result.entries>0||result.committedGroups>0)await reload();
    if(!result.ok){
      setProblems(Array.isArray(result.errors)?result.errors:[]);
      throw new Error(result.error||"Could not save the workbook.");
    }
    setMessage(`${result.entries} rows updated.`);
    if(result.planError)setError("Planning needs review. "+result.planError);
  });
  const prepare=files=>work(files,async file=>{
    const response=await fetch(url+"/prepare",{method:"POST",credentials:"same-origin",body:file,headers:{"x-jki":"1","content-type":"application/octet-stream"}});
    if(!response.ok){
      const result=await readPlannerResponse(response,{method:"POST",url:url+"/prepare"});
      throw new Error(result.error||"Could not prepare the workbook.");
    }
    const link=document.createElement("a"),objectUrl=URL.createObjectURL(await response.blob());
    link.href=objectUrl;link.download="Review_"+kind+".xlsx";document.body.appendChild(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);
    setMessage("Review workbook downloaded. Check the copied actuals before uploading it.");
  });
  return i("details",{class:"card pad mb12",children:[i("summary",{children:"Excel work offline / file back"}),i("div",{class:"col gap8 mt8",children:[i("p",{class:"small muted",children:"Download Excel, fill actual values and upload it here. Changed actuals are detected automatically. Original factory files are accepted when actual rows match safely. Unchanged rows and blank optional inputs leave existing data unchanged. Conflicts are rejected."}),(kind==="closing"||kind==="finishing")&&i(x,{href:url+"/format.xlsx",children:kind==="closing"?"Download DYEING HOUSE CLOSING FORMAT":"Download FINISHING REPORT"}),!["closing","finishing"].includes(kind)&&i(x,{href:url+".xlsx",children:"Download editable Excel"}),(kind==="closing"||kind==="finishing")&&i(x,{href:url+"/lines.xlsx",children:kind==="closing"?"Download Dyehouse Closing Excel (order lines: Done / Part done / Not done / Hold / Closed)":"Download order-line Excel (FINISHING: order-wise metres)"}),i(Ii,{label:"Upload completed Excel",accept:".xlsx",multiple:false,busy:busy?"Updating…":"",onFiles:upload}),i(Ii,{label:"Prepare existing factory Excel (review only)",accept:".xlsx",multiple:false,busy:busy?"Preparing…":"",onFiles:prepare}),error&&i(V,{kind:"warn",children:error}),message&&i("div",{role:"status",class:"small",children:message}),
    problems.length>0&&i("div",{class:"tablewrap fileback-errors",role:"region","aria-label":"Rows not saved",tabIndex:0,children:i("table",{class:"t small",children:[
      i("caption",{class:"small",children:`${problems.length} row${problems.length===1?"":"s"} not saved. Correct them and upload the same file again - rows already saved are not saved twice.`}),
      i("thead",{children:i("tr",{children:["Sheet","Row","Column","Value","Reason","Correction"].map(h=>i("th",{scope:"col",children:h},h))})}),
      i("tbody",{children:problems.slice(0,200).map((e,n)=>i("tr",{children:[e.sheet,e.row,e.column||"-",e.value===""||e.value==null?"(blank)":e.value,e.reason,e.correction].map((v,k)=>i("td",{children:String(v??"")},k))},n))})]})}),
    (kind==="closing"||kind==="finishing")&&i("p",{class:"small muted",children:kind==="closing"?"Enter STATUS on Closing. Use Lot actuals for measured KG, dyeing date and optional release date. Use the order-line file for partial dyeing.":"Enter cumulative receipts. For a shared shortage or partial shade rejection, enter each order’s metres on Order receipts. Use the order-line file for non-metre actuals."})]})]});
}

function FinishLotDialog(props) {
  const lines=props.x.lines||[];
  const [byOrder,setByOrder]=Z(!!props.x.byLine||lines.length>1||lines.some(l=>!(l.plannedMtr>0)));
  if(!byOrder||!lines.length)return i(fo,{...props,onByOrder:lines.length?()=>setByOrder(true):null});
  return i(FinishOrderLines,props);
}
function FinishOrderLines({x,tol,onClose,onSaved}) {
  const toast=u(),today=I(ii(),"iso"),lines=x.lines||[];
  const [rows,setRows]=Z(()=>Object.fromEntries(lines.map(l=>[l.id,{status:l.finStatus||"",on:l.finOn?I(l.finOn,"iso"):"",mtr:l.finMtr==null?"":String(l.finMtr),kg:l.finKg==null?"":String(l.finKg),note:l.finNote||""}])));
  const [busy,setBusy]=Z(false),[error,setError]=Z(""),saving=Ki(false);
  const name=l=>l.oid||l.order||l.id, pct=Math.round(tol*1000)/10;
  const set=(id,key,value)=>{setError("");setRows(old=>({...old,[id]:{...old[id],[key]:value}}));};
  const pick=(l,st)=>{setError("");setRows(old=>{const r={...old[l.id],status:st};return {...old,[l.id]:r};});};
  const short=l=>{const r=rows[l.id];if(r.status!=="Done"||!(l.plannedMtr>0)||r.mtr==="")return 0;const gap=l.plannedMtr-Number(r.mtr);return gap>l.plannedMtr*tol+1e-9?Math.round(gap*10)/10:0;};
  const save=async()=>{
    if(saving.current)return;
    const send=lines.filter(l=>rows[l.id].status||l.finStatus);
    if(!send.length)return setError("Select the finishing status of at least one order.");
    saving.current=true;setBusy(true);setError("");
    try{
      const res=await L("/api/finishing/lines",{day:x.day,ref:x.ref,lines:send.map(l=>{const r=rows[l.id];return {id:l.id,status:r.status,finishedOn:r.on?li(r.on):"",mtr:r.mtr,kg:r.kg,note:r.note};})});
      if(!res.ok)throw new Error(res.error||"Could not save finishing.");
      toast(res.unchanged?"No change.":`${res.lines} order line${res.lines===1?"":"s"} saved${res.redyes?` - ${res.redyes} re-dye requirement${res.redyes===1?"":"s"} made`:""}${res.lotFinished?" - lot finished":""}${res.coverageReview?". Metres short: planning decides the re-dye on the Re-dye page":""}.`,"ok",8000);
      C();onSaved();
    }catch(e){setError(e.message);}finally{saving.current=false;setBusy(false);}
  };
  const statuses=["Done","Part done","Closed","Hold","Re-process"];
  return i(Xi,{title:`Finishing by order - lot ${x.manualLot||x.ref}`,onClose:()=>{if(!saving.current)onClose();},footer:i(X,{children:[i(U,{disabled:busy,onClick:onClose,children:"Cancel"}),i(U,{kind:"primary",disabled:busy,onClick:save,children:busy?"Saving…":"Save"})]}),children:i("div",{class:"col gap12",children:[
    i("div",{class:"ink2 small",children:`${x.colour} - ${x.fabric} - dyed ${I(x.day,"ddd dd-mmm")}. More than ${pct}% metres short is re-dyed; exactly ${pct}% is not.`}),
    i("div",{class:"order-lines-list",children:lines.map(l=>{const r=rows[l.id],gap=short(l);return i("div",{class:"order-line",children:[
      i("div",{class:"order-line-id",children:[i("b",{children:name(l)}),i("span",{class:"tiny muted",children:[l.cust,l.colour].filter(Boolean).join(" · ")}),i("span",{class:"tiny",children:`${R(l.dyedKg)} kg dyed${l.plannedMtr>0?` · ${P(l.plannedMtr,1)} m planned`:""}`}),l.redyeId&&i("span",{class:"tiny muted",children:"Re-dye #"+l.redyeId})]}),
      i("div",{class:"order-line-inputs",children:[
        i("select",{class:"input",value:r.status,disabled:busy,"aria-label":`Finishing status of order ${name(l)}`,onChange:e=>pick(l,e.target.value),children:[i("option",{value:"",children:l.finStatus?"Clear saved finishing":"Select a status"}),...statuses.map(st=>i("option",{value:st,children:st},st))]}),
        r.status&&i("input",{class:"input",type:"date",value:r.on,max:today,disabled:busy,"aria-label":`Finishing date of order ${name(l)}`,onInput:e=>set(l.id,"on",e.target.value)}),
        r.status&&i("input",{class:"input",inputMode:"decimal",value:r.mtr,disabled:busy,placeholder:r.status==="Re-process"&&l.plannedMtr>0?"Accepted metres":l.plannedMtr>0&&(r.status==="Done"||r.status==="Part done")?"Finished metres":"Metres (optional)","aria-label":`Finished metres of order ${name(l)}`,onInput:e=>set(l.id,"mtr",e.target.value.replace(/[^\d.]/g,""))}),
        r.status&&i("input",{class:"input",inputMode:"decimal",value:r.kg,disabled:busy,placeholder:!(l.plannedMtr>0)&&["Done","Part done"].includes(r.status)?"Actual KG (required)":"KG (optional)","aria-label":`Finished KG of order ${name(l)}`,onInput:e=>set(l.id,"kg",e.target.value.replace(/[^\d.]/g,""))}),
        r.status&&i("input",{class:"input",value:r.note,disabled:busy,placeholder:["Closed","Hold","Re-process"].includes(r.status)?"Why":"Note (optional)","aria-label":`Finishing note of order ${name(l)}`,onInput:e=>set(l.id,"note",e.target.value)})
      ]}),
      gap>0&&i(V,{kind:"warn",children:`${P(gap,1)} m short (${Math.round(gap/l.plannedMtr*1000)/10}%) - only this shortfall is re-dyed and planned first.`}),
      r.status==="Re-process"&&i("div",{class:"tiny muted order-line-note",children:"Re-process uses the same dyed fabric, not new greige. For metre orders enter the accepted metres; enter 0 only if the whole dyed share needs re-processing."}),
      r.status==="Closed"&&i("div",{class:"tiny muted order-line-note",children:"Closed at finishing: the order goes on hold and is not planned again until planning releases it."})
    ]},l.id);})}),
    error&&i(V,{kind:"warn",children:error})
  ]})});
}
function FixedDateTable({list,canEdit,onChanged,title}) {
  const toast=u(),[busy,setBusy]=Z(""),[notes,setNotes]=Z({}),[find,setFind]=Z(""),[show,setShow]=Z("all"),[page,setPage]=Z(0),[picked,setPicked]=Z(new Set()),[bulkNote,setBulkNote]=Z("");
  if(!list?.length)return null;
  const key=f=>[f.id,f.fixed,f.proposed,f.ref].join("|"),size=25,term=find.trim().toUpperCase();
  const rows=list.filter(f=>(show==="all"||(show==="waiting")===!f.approved)&&(!term||[f.order,f.ref,f.reason].join(" ").toUpperCase().includes(term)));
  const pages=Math.max(1,Math.ceil(rows.length/size)),at=Math.min(page,pages-1),shown=rows.slice(at*size,at*size+size);
  const approve=async f=>{
    const k=key(f),note=(notes[k]||"").trim();
    if(!note)return toast("Record who agreed the new date (customer / merchandiser).","err",7000);
    setBusy(k);
    const r=await L("/api/preplan/amend",{id:f.id,fixed:f.fixed,day:f.proposed,note});
    setBusy("");
    if(!r.ok)return toast(r.error||"Could not approve the date.","err",9000);
    toast(`New DYE ON ${I(f.proposed,"ddd dd-mmm")} approved for ${f.order}.`,"ok");onChanged&&onChanged();
  };
  const revoke=async f=>{
    setBusy(key(f));
    const r=await L("/api/preplan/amend/revoke",{id:f.amendment.id});
    setBusy("");
    if(!r.ok)return toast(r.error||"Could not revoke the approval.","err",9000);
    toast("Approval revoked.","ok");onChanged&&onChanged();
  };
  const pending=list.filter(f=>!f.approved&&!f.reviewed),waiting=pending.length;
  const chosen=pending.filter(f=>picked.has(key(f))),pick=(fs,on)=>setPicked(o=>{const n=new Set(o);for(const f of fs)on?n.add(key(f)):n.delete(key(f));return n;});
  const shownWaiting=shown.filter(f=>!f.approved),allShown=shownWaiting.length>0&&shownWaiting.every(f=>picked.has(key(f)));
  const approveMany=async()=>{
    const note=bulkNote.trim();
    if(!note)return toast("Record who agreed the new dates (customer / merchandiser).","err",7000);
    setBusy("bulk");
    const r=await L("/api/preplan/amend/bulk",{note,items:chosen.map(f=>({id:f.id,fixed:f.fixed,day:f.proposed}))});
    setBusy("");
    if(!r.ok)return toast(r.error||"Could not approve the dates.","err",9000);
    setPicked(new Set());setBulkNote("");
    toast(`${r.approved||0} new DYE ON date(s) approved.`,"ok");onChanged&&onChanged();
  };
  return i("section",{class:"card pad mb12 col gap8",children:[
    i("h3",{children:title||(waiting?`${waiting} DYE ON date${waiting===1?"":"s"} to approve`:"Fixed DYE ON date changes approved")}),
    i("p",{class:"small muted",children:"The plan shows the earliest possible date. Other lots are issued without waiting for this decision."}),
    list.length>size&&i("div",{class:"row wrap gap8",children:[
      i("input",{class:"input",type:"search",placeholder:"Find order or lot","aria-label":"Find order or lot in date changes",value:find,onInput:e=>{setFind(e.target.value);setPage(0);}}),
      i("select",{class:"input","aria-label":"Show date changes",value:show,onChange:e=>{setShow(e.target.value);setPage(0);},children:[["all","All"],["waiting","Waiting for approval"],["approved","Approved"]].map(([v,t])=>i("option",{value:v,children:t},v))}),
      i("span",{class:"small muted",role:"status",children:rows.length?`${at*size+1}–${at*size+shown.length} of ${rows.length}`:"No matching date changes"})
    ]}),
    canEdit&&waiting>0&&i("div",{class:"row wrap gap8",role:"region","aria-label":"Approve several date changes",children:[
      i("span",{class:"small bold",children:`${chosen.length} selected`}),
      chosen.length<waiting&&i(U,{size:"sm",kind:"ghost",disabled:busy==="bulk",onClick:()=>pick(pending,true),children:`Select all ${waiting} waiting`}),
      chosen.length>0&&i(U,{size:"sm",kind:"ghost",disabled:busy==="bulk",onClick:()=>setPicked(new Set()),children:"Clear selection"}),
      chosen.length>0&&i("input",{class:"input",style:{minWidth:"200px"},placeholder:"Agreed by / note (for all selected)",value:bulkNote,disabled:busy==="bulk","aria-label":"Who agreed the selected new dates",onInput:e=>setBulkNote(e.target.value)}),
      chosen.length>0&&i(U,{size:"sm",kind:"primary",disabled:busy==="bulk",onClick:approveMany,children:busy==="bulk"?"Saving…":`Approve ${chosen.length} date(s)`})
    ]}),
    i("div",{class:"tablewrap",children:i("table",{class:"t",children:[
      i("thead",{children:i("tr",{children:[canEdit&&i("th",{children:shownWaiting.length>0&&i("input",{type:"checkbox","aria-label":"Select the waiting date changes on this page",checked:allShown,onChange:e=>pick(shownWaiting,e.target.checked)})},"pick"),...["Order","Lot","Fixed DYE ON","Proposed","Why","Planning approval"].map(h=>i("th",{children:h},h))]})}),
      i("tbody",{children:shown.map(f=>{const k=key(f),a=f.amendment;return i("tr",{class:picked.has(k)&&!f.approved?"sel":"",children:[
        canEdit&&i("td",{children:!f.approved&&i("input",{type:"checkbox","aria-label":`Select the date change of ${f.order} ${f.ref||""}`,checked:picked.has(k),onChange:e=>pick([f],e.target.checked)})}),
        i("td",{class:"nowrap bold",children:f.order}),i("td",{class:"nowrap",children:f.ref||""}),
        i("td",{class:"nowrap",children:I(f.fixed,"ddd dd-mmm")}),i("td",{class:"nowrap bold",children:I(f.proposed,"ddd dd-mmm")}),
        i("td",{class:"small",children:f.reason}),
        i("td",{children:f.approved?i("div",{class:"col gap4",children:[i(M,{kind:"good",children:"Approved"}),a&&i("span",{class:"tiny muted",children:`${a.by}${a.note?": "+a.note:""}`}),canEdit&&a&&i(U,{size:"sm",kind:"ghost",disabled:busy===k,onClick:()=>revoke(f),children:"Revoke"})]}):canEdit?i("div",{class:"row wrap gap4",children:[i("input",{class:"input",style:{minWidth:"150px"},placeholder:"Agreed by / note",value:notes[k]||"",disabled:busy===k,"aria-label":`Who agreed the new date for ${f.order}`,onInput:e=>{const v=e.target.value;setNotes(o=>({...o,[k]:v}));}}),i(U,{size:"sm",kind:"primary",disabled:busy===k,onClick:()=>approve(f),children:busy===k?"Saving…":"Approve "+I(f.proposed,"dd-mmm")})]}):i(M,{kind:"warn",children:"Waiting for planning"})})
      ]},k);})})
    ]})}),
    pages>1&&i("div",{class:"row gap8",children:[
      i(U,{size:"sm",disabled:at===0,onClick:()=>setPage(at-1),children:"Previous"}),
      i("span",{class:"small",children:`Page ${at+1} of ${pages}`}),
      i(U,{size:"sm",disabled:at>=pages-1,onClick:()=>setPage(at+1),children:"Next"})]})
  ]});
}
const REQ_STATUS={pending:["warn","Waiting for planning"],approved:["good","Approved"],modified:["good","Approved with changes"],rejected:["crit","Rejected"],withdrawn:["","Withdrawn"]};
function RequestsPanel({user}) {
  const toast=u(),merch=useOwners().merch,{data,error,reload}=B("/api/requests"),{data:pre}=B(merch?"/api/preplan":null);
  const [dialog,setDialog]=Z(null),[selected,pick]=Z([]),[photo,setPhoto]=Z('');
  s(()=>{pick([]);setDialog(null);setPhoto('');},[user.owners]);
  const blank={kind:"BOOKING",key:"",day:"",note:"",cust:"",fabric:"",colour:"",kg:"",expires:"",swatchType:"CUSTOMER",swatchLot:"",target:""};
  const [form,setForm]=Z(blank),[busy,setBusy]=Z(""),[edit,setEdit]=Z({}),[history,setHistory]=Z(false);
  if(error)return i(V,{kind:"warn",children:error});
  if(!data)return i(T,{});
  const rows=data.rows||[],pending=rows.filter(r=>r.status==="pending"),done=rows.filter(r=>r.status!=="pending");
  const field=(k,v)=>setForm(o=>({...o,[k]:v}));
  const iso=d=>d?I(d,"iso"):"",minDay=iso(data.firstOpenDay);
  const what=r=>r.kind==="BOOKING"?`${r.cust} · ${r.fabric} · ${r.colour} · ${R(r.kg)} kg`:r.kind==="CANCEL"?`Cancel ${r.oid||(r.so?"SO "+r.so:"booking "+r.target)}`:`${r.oid||(r.so?"SO "+r.so:"")}${r.cust?" · "+r.cust:""}${r.colour?" · "+r.colour:""}${r.kind==="SWATCH"?` · ${[r.swatch_type,r.swatch_lot].filter(Boolean).join(" ")}`:""}`;
  const when=r=>r.kind==="FIRST"?"FIRST":r.day?I(r.day,"ddd dd-mmm-yyyy"):"";
  const submit=async e=>{
    e.preventDefault();
    if(busy)return;
    const f=form,body={kind:f.kind,note:f.note};
    if(["DYEON","FIRST","SWATCH"].includes(f.kind))body.key=f.key.trim();
    if(f.kind==="DYEON"||f.kind==="BOOKING")body.day=f.day?li(f.day):"";
    if(f.kind==="BOOKING")Object.assign(body,{cust:f.cust,fabric:f.fabric,colour:f.colour,kg:f.kg,expires:f.expires?li(f.expires):""});
    if(f.kind==="SWATCH")Object.assign(body,{swatchType:f.swatchType,swatchLot:f.swatchLot});
    if(f.kind==="CANCEL")body.target=Number(f.target)||0;
    setBusy("submit");
    const r=await L("/api/requests/submit",body);
    setBusy("");
    if(!r.ok)return toast(r.error||"Could not send the request.","err",9000);
    toast(r.message||"Request sent to planning.","ok",7000);
    setForm({...blank,kind:f.kind});reload();
  };
  const withdraw=async r=>{setBusy("w"+r.id);const x=await L("/api/requests/withdraw",{id:r.id,rev:r.rev});setBusy("");if(!x.ok)return toast(x.error||"Could not withdraw.","err",8000);toast("Request withdrawn.","ok");reload();};
  const setE=(id,k,v)=>setEdit(o=>({...o,[id]:{...o[id],[k]:v}}));
  const decide=async(r,action)=>{
    const e=edit[r.id]||{};
    if(action==="reject"&&!(e.note||"").trim())return toast("Give the reason for rejecting the request.","err",7000);
    const body={id:r.id,rev:r.rev,action,note:e.note||""};
    if(action==="approve"&&(r.kind==="DYEON"||r.kind==="BOOKING")&&e.day)body.day=li(e.day);
    if(action==="approve"&&r.kind==="BOOKING"){if(e.kg!==undefined&&e.kg!=="")body.kg=e.kg;if(e.expires!==undefined)body.expires=e.expires?li(e.expires):"";}
    setBusy("d"+r.id);
    const x=await L("/api/requests/decide",body);
    setBusy("");
    if(!x.ok){toast(x.error||"Could not record the decision.","err",9000);reload();return;}
    const decision=x.status==="modified"?"Approved with changes":"Approved";
    toast(action==="reject"?"Request rejected.":decision+(x.replanned?". Plan refreshed.":x.draftUpdated?". Draft refreshed.":"."),"ok");
    reload();C();
  };
  const badge=r=>{const b=REQ_STATUS[r.status]||["",r.status];return i(M,{kind:b[0],children:b[1]});};
  const decideCell=(r,e)=>i("div",{class:"col gap4 req-decide",children:[
    (r.kind==="DYEON"||r.kind==="BOOKING")&&i("input",{class:"input",type:"date",min:minDay,value:e.day??iso(r.day),"aria-label":`Approved DYE ON date for request ${r.id}`,onInput:ev=>setE(r.id,"day",ev.target.value)}),
    r.kind==="BOOKING"&&i("input",{class:"input",inputMode:"decimal",placeholder:"KG",value:e.kg??String(r.kg??""),"aria-label":`Approved KG for request ${r.id}`,onInput:ev=>setE(r.id,"kg",ev.target.value.replace(/[^\d.]/g,""))}),
    r.kind==="BOOKING"&&i("input",{class:"input",type:"date",value:e.expires??iso(r.expires),"aria-label":`Booking release date for request ${r.id}`,onInput:ev=>setE(r.id,"expires",ev.target.value)}),
    i("input",{class:"input",placeholder:"Note (needed to reject)",value:e.note||"","aria-label":`Decision note for request ${r.id}`,onInput:ev=>setE(r.id,"note",ev.target.value)}),
    i("div",{class:"row gap4",children:[i(U,{size:"sm",kind:"primary",disabled:busy==="d"+r.id,onClick:()=>decide(r,"approve"),children:"Approve"}),i(U,{size:"sm",kind:"ghost",disabled:busy==="d"+r.id,onClick:()=>decide(r,"reject"),children:"Reject"})]})
  ]});
  const list=(items,decideMode)=>i("div",{class:"tablewrap",children:i("table",{class:"t",children:[
    i("thead",{children:i("tr",{children:["#","Request","Order / booking","Date","Merchandiser","Status",decideMode?"Planning decision":"Plan"].map(h=>i("th",{children:h},h))})}),
    i("tbody",{children:items.map(r=>i("tr",{children:[
      i("td",{class:"n",children:[merch&&r.mine&&r.status==="pending"&&i("input",{type:"checkbox","aria-label":"Select request "+r.id,checked:selected.some(x=>x.id===r.id),onChange:e=>pick(e.target.checked?[...selected,{id:r.id,rev:r.rev}]:selected.filter(x=>x.id!==r.id))}),r.id]}),
      i("td",{children:[r.label,r.attached?i(U,{size:'sm',onClick:async()=>{const x=await L('/api/requests/attachment?id='+r.id);if(x.ok)setPhoto(x.attachment);else toast(x.error,'err')},children:'View photo'}):null,
      i('div',{class:'tiny muted',children:'Submitted '+I(r.at,'dd-mmm-yyyy')}),
      r.history?.length>1&&i('details',{children:[i('summary',{children:'Changes'}),r.history.map((h,n)=>i('div',{children:[I(h.at,'dd-mmm-yyyy'),h.action,h.kind,h.day&&I(h.day,'dd-mmm-yyyy'),h.note].filter(Boolean).join(' · ')},n))]}),r.note&&i("div",{class:"tiny muted",children:r.note})]}),
      i("td",{class:"small",children:what(r)}),
      i("td",{class:"nowrap",children:[when(r),r.requestedDay&&r.requestedDay!==r.day&&i("div",{class:"tiny",children:"Requested "+I(r.requestedDay,"dd-mmm-yyyy")})]}),
      i("td",{children:r.merch}),
      i("td",{children:[badge(r),r.decision&&i("div",{class:"tiny muted",children:r.decision}),r.decided_by&&r.status!=="withdrawn"&&i("div",{class:"tiny muted",children:"by "+r.decided_by})]}),
      i("td",{children:decideMode?decideCell(r,edit[r.id]||{}):[r.result?.status&&i("span",{class:"tiny",children:`${r.result.status}${r.result.refs?" · "+r.result.refs:""}`}),r.planning&&i("div",{class:"small",children:[r.planning.state,r.planning.from&&I(r.planning.from,"dd-mmm-yyyy"),r.planning.machines?.join(", "),r.planning.refs?.join(", "),r.planning.reason].filter(Boolean).join(" · ")}),
      merch&&r.mine&&r.status==="pending"&&i(U,{size:"sm",onClick:()=>setDialog(r),children:"Edit"}),
      merch&&r.mine&&r.status==="pending"&&i(U,{size:"sm",kind:"ghost",disabled:busy==="w"+r.id,onClick:()=>withdraw(r),children:"Withdraw"})]})
    ]},r.id))})
  ]})});
  const kinds=(data.kinds||[]).filter(k=>['BOOKING','CANCEL'].includes(k.key)),myPre=pre?.rows||[];
  const remove=async()=>{
    setBusy('remove');
    const answer=await L('/api/requests/remove',{rows:selected});
    setBusy('');pick([]);reload();
    toast(answer.error||answer.rows?.find(r=>!r.ok)?.error||answer.saved+' withdrawn',answer.saved?'ok':'err');
  };
  return i("div",{class:"col gap12 mb12 requests-panel",children:[
    dialog&&i(RequestDialog,{excelImport:dialog==='excel',old:dialog.id?dialog:null,close:()=>setDialog(null),done:()=>{pick([]);reload()}}),
    data.canSubmit&&i('div',{class:'row wrap gap8',children:[
      i(U,{kind:'primary',icon:'plus',onClick:()=>setDialog({}),children:'New Request'}),
      i(U,{icon:'upload',onClick:()=>setDialog('excel'),children:'Import Excel'}),
      i(U,{icon:'file',onClick:()=>downloadRequestTemplate().catch(()=>toast('Template download failed. Please try again.','err')),children:'Download Template'}),
      i(U,{icon:'download',onClick:()=>exportRequests(rows).catch(()=>toast('Export failed. Reload and retry.','err')),children:'Export Excel'}),
      i(U,{disabled:!!busy||!selected.length,onClick:remove,children:'Withdraw selected ('+selected.length+')'})
    ]}),
    photo&&i('div',{class:'card pad',children:[i(U,{onClick:()=>setPhoto(''),children:'Close photo'}),i('img',{src:photo,alt:'Swatch reference',style:{maxWidth:'100%',maxHeight:'40vh'}})]}),
    data.canSubmit&&i("details",{class:"card pad",children:[i("summary",{children:"Capacity booking or cancellation"}),i("form",{class:"col gap8",onSubmit:submit,children:[
      i("h3",{children:"New request to planning"}),
      i("p",{class:"small muted",children:"Planning approval is required."}),
      i("div",{class:"req-form",children:[
        i(N,{label:"Request",children:i("select",{class:"input",value:form.kind,onChange:e=>field("kind",e.target.value),children:kinds.map(k=>i("option",{value:k.key,children:k.label},k.key))})}),
        ["DYEON","FIRST","SWATCH"].includes(form.kind)&&i(N,{label:"Order ID (or SO + order no.)",children:i("input",{class:"input",value:form.key,required:true,onInput:e=>field("key",e.target.value)})}),
        (form.kind==="DYEON"||form.kind==="BOOKING")&&i(N,{label:"DYE ON date",hint:"First open day "+I(data.firstOpenDay,"ddd dd-mmm"),children:i("input",{class:"input",type:"date",min:minDay,value:form.day,required:true,onInput:e=>field("day",e.target.value)})}),
        form.kind==="BOOKING"&&i(N,{label:"Customer",children:i("select",{class:"input",value:form.cust,required:true,onChange:e=>field("cust",e.target.value),children:[i("option",{value:"",children:"Select…"}),...(data.customers||[]).map(c=>i("option",{value:c,children:c},c))]})}),
        form.kind==="BOOKING"&&i(N,{label:"Fabric",children:i("input",{class:"input",value:form.fabric,required:true,onInput:e=>field("fabric",e.target.value)})}),
        form.kind==="BOOKING"&&i(N,{label:"Colour",children:i("input",{class:"input",value:form.colour,required:true,onInput:e=>field("colour",e.target.value)})}),
        form.kind==="BOOKING"&&i(N,{label:"KG",children:i("input",{class:"input",inputMode:"decimal",value:form.kg,required:true,onInput:e=>field("kg",e.target.value.replace(/[^\d.]/g,""))})}),
        form.kind==="BOOKING"&&i(N,{label:"Release if no ERP order by (optional)",children:i("input",{class:"input",type:"date",min:form.day||minDay,value:form.expires,onInput:e=>field("expires",e.target.value)})}),
        form.kind==="SWATCH"&&i(N,{label:"Standard",children:i("select",{class:"input",value:form.swatchType,onChange:e=>field("swatchType",e.target.value),children:(data.swatchTypes||[]).map(t=>i("option",{value:t.key,children:t.label},t.key))})}),
        form.kind==="SWATCH"&&form.swatchType==="LAST"&&i(N,{label:"Lot no. of the last supply",children:i("input",{class:"input",value:form.swatchLot,required:true,onInput:e=>field("swatchLot",e.target.value)})}),
        form.kind==="CANCEL"&&i(N,{label:"Approved pre-plan to cancel",children:i("select",{class:"input",value:form.target,required:true,onChange:e=>field("target",e.target.value),children:[i("option",{value:"",children:myPre.length?"Select…":"No approved pre-plan"}),...myPre.map(x=>i("option",{value:x.id,children:`${x.oid||(x.so?"SO "+x.so:"Booking "+x.cust)} · ${x.first?"FIRST":x.day?I(x.day,"dd-mmm"):""}`},x.id))]})}),
        i(N,{label:"Note (optional)",children:i("input",{class:"input",value:form.note,maxLength:300,onInput:e=>field("note",e.target.value)})})
      ]}),
      i("div",{class:"row gap8",children:i(U,{kind:"primary",type:"submit",disabled:busy==="submit",children:busy==="submit"?"Sending…":"Send to planning"})})
    ]})]}),
    data.canDecide&&pending.length>0&&i("section",{class:"card pad col gap8",children:[i("h3",{children:`${pending.length} merchandiser request${pending.length===1?"":"s"} waiting`}),list(pending,true)]}),
    !data.canDecide&&pending.length>0&&i("section",{class:"card pad col gap8",children:[i("h3",{children:merch?"Requests waiting for planning":"Requests waiting for planning"}),list(pending,false)]}),
    data.canDecide&&(data.bookings||[]).length>0&&i("details",{class:"card pad",children:[i("summary",{children:`${data.bookings.length} capacity booking${data.bookings.length===1?"":"s"} waiting for one matching ERP order`}),i("div",{class:"tablewrap",children:i("table",{class:"t",children:[i("thead",{children:i("tr",{children:["Booking","Customer","Fabric","Colour","KG","ERP orders found"].map(h=>i("th",{children:h},h))})}),i("tbody",{children:data.bookings.map(b=>i("tr",{children:[i("td",{children:"BOOK-"+b.id}),i("td",{children:b.cust}),i("td",{children:b.fabric}),i("td",{children:b.colour}),i("td",{class:"n",children:R(b.kg)}),i("td",{class:"small",children:b.candidates?.length?b.candidates.map(c=>c.oid||"SO "+c.order).join(", ")+(b.status==="ambiguous"?" (choose one: edit the pre-plan)":""):"None yet"})]},b.id))})]})})]}),
    done.length>0&&i("details",{class:"card pad",open:history,onToggle:e=>setHistory(e.currentTarget.open),children:[i("summary",{children:`Decided requests (${done.length})`}),history&&list(done,false)]})
  ]});
}
function PrePlanWorkspace(props) {
  return i("div",{class:"col gap12",children:[props.user.canSeeRequests&&i(RequestsPanel,{user:props.user}),i(PrePlanPage,{user:props.user,request:L,upload:zi,useRead:B,toast:u(),refresh:C,formatDate:I,generate:()=>L("/api/nath/pendency/generate",{})})]});
}
const CLOSURE_KIND={"Finished":"good","Closed without finishing date":"good","Open":"warn","Short closed / cancelled":"","Not issued":""};
function ClosurePanel({closures}) {
  const list=Object.entries(closures||{});
  if(!list.length)return null;
  return i("section",{class:"card pad col gap8",children:[
    i("h3",{children:"Final fabric closure"}),
    i("div",{class:"tablewrap",children:i("table",{class:"t",children:[
      i("thead",{children:i("tr",{children:["Order ID","State","Last actual finishing","Final fabric closure","Still open"].map(h=>i("th",{children:h},h))})}),
      i("tbody",{children:list.map(([oid,c])=>i("tr",{children:[
        i("td",{class:"nowrap bold",children:oid}),
        i("td",{children:i(M,{kind:CLOSURE_KIND[c.state]??"",children:c.state})}),
        i("td",{class:"nowrap",children:c.finishedOn?I(c.finishedOn,"ddd dd-mmm-yyyy"):"-"}),
        i("td",{class:"nowrap",children:c.finalFabricClosureOn?I(c.finalFabricClosureOn,"ddd dd-mmm-yyyy"):c.disposition?`${c.disposition.why}${c.disposition.on?" "+I(c.disposition.on,"dd-mmm-yyyy"):""}`:"-"}),
        i("td",{class:"small",children:c.openCount?[...(c.open||[]).map((o,n)=>i("div",{children:String(o)},n)),c.openCount>(c.open||[]).length&&i("div",{class:"tiny muted",children:`+${c.openCount-(c.open||[]).length} more`})]:"-"})
      ]},oid))})
    ]})}),
  ]});
}
function ManualSlotEditor({day,onSaved}) {
  const toast=u(),[open,setOpen]=Z(false),[search,setSearch]=Z(""),[busy,setBusy]=Z(false);
  const [form,setForm]=Z({key:"",action:"move",day:I(day,"iso"),mc:"",batch:"",note:""});
  const term=search.trim(), query=Qi(term,250);
  const {data,error,reload,loading,refreshing}=B(open?"/api/plan/slots?q="+encodeURIComponent(query)+(form.action==="assign"?"&waiting=1":form.action==="hold"?"&hold=1":""):null);
  const searching=term!==query||loading;
  const editSearch=event=>{
    const value=event.currentTarget.value;
    setSearch(value);
    if(form.key&&value.trim()!==term) setForm(old=>({...old,key:""}));
  };
  s(()=>{setForm(previous=>({...previous,day:I(day,"iso")}));},[day]);
  const field=(key,value)=>setForm(previous=>({...previous,[key]:value}));
  const needsSlot=!['hold','release'].includes(form.action);
  const choices=form.action==="release"?(data?.slots||[]):(data?.lots||[]);
  const selectedLot=choices.find(lot=>lot.key===form.key);
  const canSave=!busy&&!searching&&!refreshing&&!error&&!!selectedLot&&!!data?.planId&&(!data.stale||form.action==="release");
  const exceptions=form.action==="assign" ? (selectedLot?.thresholdMachines||[]) : [];
  const lower=exceptions.find(m=>m.name===form.mc);
  const availableMachines=(data?.machines||[]).filter(machine=>!selectedLot?.club||exceptions.some(m=>m.name===machine.name)||
    selectedLot.club.machineFit.eligible.includes(machine.name));
  const save=async event=>{
    event.preventDefault();
    if(!canSave)return;
    setBusy(true);
    try{
      const result=await L("/api/plan/slots",{...form,belowTarget:!!lower,day:li(form.day),planId:data.planId});
      if(!result.ok){toast([result.error||"Could not save the slot change.",result.action].filter(Boolean).join(" "),"err",9000);reload();return;}
      toast(result.replanned?"Machine plan updated.":"Assignment released. Review planning data to re-plan.","ok");
      setForm(old=>({...old,key:"",note:""}));reload();onSaved();C();
    }finally{setBusy(false);}
  };
  const actions=[["move","Move to a free batch"],["assign","Assign an unplanned lot"],["replace","Replace a scheduled lot"],["swap","Swap two scheduled lots"],["hold","Hold a lot"],["release","Release an assignment or hold"]];
  return i("details",{class:"card pad mb12 noprint",open,onToggle:e=>setOpen(e.currentTarget.open),children:[
    i("summary",{children:"Manual machine slots"}),
    open&&i("div",{class:"col gap8 mt8",children:[
      // Keep the form mounted across request keys and keep variable warnings in one child.
      error&&!searching&&i(PlanRequestError,{message:error,retry:reload}),
      i("form",{class:"col gap8",onSubmit:save,children:[
        data?.stale&&i(V,{kind:"warn",children:"Generate the production plan before editing batches."}),
        (data?.slots||[]).filter(x=>x.status==="conflict").map(x=>i(V,{kind:"warn",children:x.reason},x.key)),
        i("div",{class:"row wrap gap8",children:[
          i(N,{label:"Slot action",children:i("select",{class:"input",value:form.action,onChange:e=>setForm(old=>({...old,action:e.target.value,key:""})),children:actions.map(([v,t])=>i("option",{value:v,children:t},v))})}),
          form.action!=="release"&&i(N,{label:"Find a lot",children:i("input",{class:"input","aria-label":"Find a lot",value:search,onChange:editSearch,placeholder:"Lot, card, Order ID, fabric or colour"})}),
          i(N,{label:"Lot to change",children:i("select",{class:"input","aria-label":"Lot to change",required:true,disabled:searching||!!error,value:selectedLot?.key||"",onChange:e=>field("key",e.target.value),children:[i("option",{value:"",children:searching?"Searching…":error?"Unavailable":!choices.length?"No matches":"Select a lot"}),...choices.map(l=>i("option",{value:l.key,children:l.ids?[l.ref||"Unplanned",l.ids,l.colour,R(l.kg)+" kg"].join(" · "):[l.hold?"Held lot":I(l.day,"dd-mmm")+" "+l.mc+" B"+l.batch,l.note].join(" · ")},l.key))]})})
        ]}),
        needsSlot&&selectedLot?.club&&!availableMachines.length&&i(V,{kind:"warn",children:selectedLot.club.reason}),
        needsSlot&&i("div",{class:"row wrap gap8",children:[
          i(N,{label:"Working date",children:i("input",{class:"input",type:"date",required:true,value:form.day,onInput:e=>field("day",e.target.value)})}),
          i(N,{label:"Target machine",children:i("select",{class:"input",required:true,value:form.mc,onChange:e=>setForm(old=>({...old,mc:e.target.value,batch:""})),children:[i("option",{value:"",children:"Select a machine"}),...availableMachines.map(m=>i("option",{value:m.name,children:m.name},m.name))]})}),
          i(N,{label:"Batch number",children:i("input",{class:"input",type:"number",min:1,max:data?.machines?.find(m=>m.name===form.mc)?.batches,required:true,value:form.batch,onInput:e=>field("batch",e.target.value)})})
        ]}),
        lower&&i(V,{kind:"warn",children:i("label",{children:[
          i("input",{type:"checkbox",required:true},form.key+form.mc),
          " Approve "+selectedLot.kg+" KG below the "+lower.target+" KG target on "+lower.name+
          ". Verified minimum "+lower.min+" KG. "+lower.evidence]})}),
        form.action==="assign"&&selectedLot&&!exceptions.length&&i("small",{children:"Below-target assignments require a matching verified machine profile in Settings."}),
        i(N,{label:"Reason for change",children:i("input",{class:"input",required:true,maxLength:300,value:form.note,onInput:e=>field("note",e.target.value)})}),
        i(U,{kind:"primary",type:"submit",disabled:!canSave,children:busy?"Saving…":"Save slot change"})
      ]})
    ]})
  ]});
}
function OwnerExceptions({ex,busy,onSync}) {
  if(!ex)return null;
  const held=ex.held||[],stale=ex.staleClosedDetails||[],closing=ex.closingPending||[];
  if(!held.length&&!stale.length&&!closing.length)return null;
  const cards=x=>(Array.isArray(x.jobCards)?x.jobCards:String(x.jobCards||"").split(",")).map(v=>String(v).trim()).filter(Boolean).join(", ");
  return i("div",{class:"col gap8 owner-exceptions",role:"region","aria-label":"Planning exceptions",children:[
    held.length>0&&i("div",{class:"simple-review exception-held",children:[
      i("strong",{children:`${ex.heldOrders||held.length} order${(ex.heldOrders||held.length)===1?"":"s"} held - existing Job Card reconciliation`}),
      i("div",{class:"small",children:"Eligible lots can proceed. Correct the listed records in ERP and re-plan to include them."}),
      i("details",{class:"clean-details",children:[i("summary",{children:"Show held orders and reasons"}),
        i("ul",{class:"exception-list",children:held.slice(0,150).map(h=>i("li",{children:[i("b",{children:h.orderId}),i("span",{children:" - "+(h.reasons||[]).join("; ")})]},h.orderId))}),
        held.length>150&&i("div",{class:"tiny muted",children:`+${held.length-150} more (search the order on Plan)`})]}),
      i("div",{class:"row wrap gap8",children:[i(U,{kind:"outline",disabled:!!busy,onClick:onSync,children:busy==="sync"?"Syncing...":"Sync latest Open Job Cards"}),i("span",{class:"tiny muted",children:"Import the latest complete Open Job Cards in ERP Imports first, then sync."})]})
    ]}),
    stale.length>0&&i("details",{class:"clean-details exception-info",children:[
      i("summary",{children:`Closed in Pendency - stale Open Job Card (${ex.staleClosed||stale.length}) - information only`}),
      i("div",{class:"tiny muted",children:"The Pendency marks these lots closed (C); the Open Job Cards report still lists them. They are never dyed again and do not block planning or issue. No actual date or KG is assumed."}),
      i("ul",{class:"exception-list",children:stale.slice(0,150).map((x,k)=>i("li",{children:[i("b",{children:x.orderId}),i("span",{children:` - lot ${x.lot||"-"}${cards(x)?" - JC "+cards(x):""}${x.kg?` - ${R(x.kg)} kg`:""}`})]},x.orderId+"|"+x.lot+"|"+k))})
    ]}),
    closing.length>0&&i("div",{class:"simple-review exception-closing",children:[
      i("strong",{children:"Dye-house closing NOT UPDATED"}),
      i("div",{class:"small",children:ex.closingWarning||"Enter the dye-house closing of the issued days."}),
      i("div",{class:"tiny muted",children:"Issued lots stay reserved until closed; planning and issue of other work continue."}),
      i("a",{class:"btn outline small",href:"#/closings",children:"Complete closing"})
    ]})
  ]});
}
function DirectProductionPanel({data,reload}) {
  s(() => {
    if (!["pending","retry"].includes(data.reconciliation?.state)) return;
    const interval = setInterval(reload, 3000);
    return () => clearInterval(interval);
  }, [data.reconciliation?.state, reload]);
  const toast=u(),[busy,setBusy]=Z(""),[error,setError]=Z(""),[dates,setDates]=Z({});
  const ready=data.readiness||{}, opening=data.openingImport;
  const stock=(data.imports||[]).find(row=>row.module==="u2-stock");
  const canGenerate=ready.forecast||ready.pendency;
  const capacity=ready.openingMode==="capacity";
  const openingMessage=ready.openingError && !/^Synchronize /i.test(ready.openingError) ? ready.openingError : "";
  const generate=async()=>{
    if(busy||!canGenerate)return;
    setBusy("generate");setError("");
    try{
      const result=await L("/api/nath/pendency/generate",{});
      if(!result.ok)throw new Error(result.error);
      C();ci(result.draftOnly?"/machine/draft":"/machine");
    }catch(error){setError(error.message || "Could not generate the plan.");await reload();}
    finally{setBusy("");}
  };
  const dateField=(module,report)=>{
    if(!report?.snapshotId||!report.count)return null;
    if(report.reportAsOf){
      if(module!=="u2-stock"||report.stockComplete!==false||report.retainedStockCount!==0)return null;
      return i(U,{kind:"outline",disabled:!!busy,children:"Confirm full U-2 stock",onClick:async()=>{
        setBusy("complete");setError("");
        try{
          const result=await L("/api/nath/verify-snapshot-date",{module,snapshotId:report.snapshotId,confirmed:true,confirmComplete:true});
          if(!result.ok)throw new Error(result.error);
          C();await reload();
        }catch(error){setError(error.message);}finally{setBusy("");}
      }});
    }
    return i("form",{class:"row wrap gap8",onSubmit:async event=>{
      event.preventDefault();
      if(busy||!dates[module])return;
      setBusy("date");setError("");
      try{
        const result=await L("/api/nath/verify-snapshot-date",{module,snapshotId:report.snapshotId,reportAsOf:dates[module],confirmed:true});
        if(!result.ok)throw new Error(result.error);
        C();await reload();
      }catch(error){setError(error.message);}finally{setBusy("");}
    },children:[
      i("label",{class:"small",children:["ERP report date ",i("input",{type:"date",class:"input",required:true,max:todayISO(),value:dates[module]||"",onChange:event=>setDates({...dates,[module]:event.target.value})})]}),
      i(U,{type:"submit",disabled:!!busy,children:"Save date"})
    ]});
  };
  const status=(title,description,action,date)=>i("section",{class:"direct-status-item direct-input-tile col gap8",children:[
    i("strong",{children:title}),i("span",{class:"small muted",children:description}),action,date
  ]});
  return i("section",{class:"card full-pendency-quick direct-workspace simple-workspace",children:[
    i("div",{class:"hd",children:i("h3",{children:"Reconciliation and capacity"})}),
    i("div",{class:"bd col gap12",children:[
      error&&i(V,{kind:"warn",children:error}),
      i("div",{class:"simple-input-summary",children:[
        status("Open Job Cards",capacity?"Approved capacity":openingMessage||opening?.reportAsOf||"Update the Open Job Cards report.",
          (ready.nextAction?.kind==="opening"||!opening?.committed)&&i("a",{class:"btn ghost small",href:"/imports/job-cards-opening",children:"Update Job Cards"}),dateField("jobcards",opening)),
        status("U-2 Greige Stock",ready.stockError||stock?.reportAsOf||"Uses stock saved in NathColor.",
          i("a",{class:"btn ghost small",href:"/imports/greige-stock-u2",children:"Update U-2 stock"}),dateField("u2-stock",stock))
      ]}),
      i(OwnerExceptions,{ex:ready.exceptions,busy,onSync:generate}),
      data.clubReview&&i(ClubReviewPanel,{data,reload}),
      i("details",{class:"simple-more",children:[
        i("summary",{children:"Production options"}),
        i("div",{class:"col gap8",children:[
          i("div",{class:"row wrap gap8",children:[
            i("a",{class:"btn outline small",href:"/imports/job-cards-closing",children:"Closed Job Cards"}),
            i("a",{class:"btn outline small",href:"#/greige/stock",children:"Planner stock balances"}),
            i("a",{class:"btn outline small",href:"#/settings/erp",children:"Production setup"})
          ]}),
          i(BackerRequirementEvidence,{request:L,refresh:reload})
        ]})
      ]})
    ]})
  ]});
}
function NathPage({ user: p, settingsOnly=false }) {
  let a = u(),
    { data: o, reload: r, error: loadError } = B("/api/nath", [], { live: !1 }),
    [v, c] = Z(""),
    [pv, setPv] = Z(null),
    [draft, setDraft] = Z(null),
    [draftDay, setDraftDay] = Z(0),
    [complete, setComplete] = Z(false),
    [fullHistory, setFullHistory] = Z(false),
    [historyFrom, setHistoryFrom] = Z(""),
    [opt, setOpt] = Z(null);
  if (!o) return loadError ? i("section",{class:"card bd col gap8",children:[i(V,{kind:"warn",children:loadError}),i(U,{onClick:r,children:"Retry loading planning data"})]}) : i(T, {});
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
    op = opt || { ordersFrom: x.ordersFrom, days: x.days, erpKg: x.erpKg !== !1 },
    take = async (what) => {
      c(what === "greige" ? "Taking the greige stock..." : "Taking the orders from NathColor...");
      let q = await L("/api/nath/refresh", what ? { what } : {});
      c("");
      if (q.ok) a(q.changed && q.changed.length ? "Taken from NathColor: " + q.changed.map((t) => ({ P: "orders", J: "open job cards", G: "greige stock" })[t]).join(", ") : "The planner has NathColor's latest data already.", "ok", 8000);
      else a(q.error, "err", 1e4);
      C(), r();
    },
    recheck = async () => {
      setDraft(null); c("Rechecking latest ERP imports...");
      const q=await L("/api/nath/pendency/preview");
      c(""); setComplete(false);setFullHistory(false);setHistoryFrom("");
      if(q.ok) {setPv(q);} else {setPv(null);a(q.error,"err",1e4);}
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
  if(pl&&!settingsOnly)return i(DirectProductionPanel,{data:x,reload:r});
  return i("div", {
    class: "col gap16",
    style: { width: "100%", maxWidth: "none" },
    children: [
      settingsOnly&&pl&&i(PlanningSetupPanel,{data:x,reload:r}),
      x.ordersFrom !== "upload" && i("details", {class:"card nath-advanced", children:[
        i("summary", {class:"hd",children:i("h3",{children:"Check ERP data (advanced)"})}),
        i("div",{class:"bd col gap12",children:[
          i("div",{class:"small",children:"Upload the complete current Customer Wise Order Pendency for all outstanding orders, including old orders. Balance is delivery demand, not dyeing demand. Open/closed job cards and dispatch history must still agree."}),
          x.pendency ? i("div",{class:"small",children:[i("b",{children:"Active: "}),x.pendency.name," · ",x.pendency.reportDate," · ",P(x.pendency.unique)," unique orders · confirmed by ",x.pendency.confirmedBy]}) : i(V,{kind:"warn",children:"The order report is not confirmed yet. Confirm it before planning production or issuing lots. You can make a draft plan below in the meantime."}),
          pl && i("a",{class:"btn outline",href:"/imports/pendency",children:"Upload Pendency"}),
          pl && !pv && i(U,{disabled:!!v,onClick:recheck,children:"Recheck saved preview after ERP imports"}),
          pv && i("div",{class:"col gap8",children:[
            i("div",{class:"bold",children:[pv.preview.name," · Sheet: ",pv.preview.sheetName," · ",pv.preview.reportDate," (",pv.preview.dateSource,")"]}),
            i("div",{class:"grid g3 small",children:[num("snapshot Order IDs",pv.preview.unique),num("duplicate IDs",pv.preview.duplicates),num("matched Order Book",pv.counts.snapshotMatched),num("missing Order Book",pv.counts.snapshotMissingMaster),num("eligible candidates",pv.counts.lines),num("review (all history)",pv.counts.historyReview),num("current ERP review",pv.counts.snapshotActiveReview),num("complete opening snapshot",pv.counts.openingSnapshotValid?1:0)]}),
            pv.preview.missingQuantity>0 && i(V,{kind:"warn",children:`${pv.preview.missingQuantity} rows lack quantities in their own order unit. These are withheld for review. Export the full ERP report including KG/other required units; do not relabel metres as KG.`}),
            pv.confirmationError && i(V,{kind:"warn",children:pv.confirmationError}),
            !pv.counts.openingSnapshotValid && i("a",{class:"btn ghost",href:"/imports/job-cards-opening",target:"_top",children:"Open ERP Imports — Open Job Cards"}),
            pv.confirmationError && i("div",{class:"small muted",children:"After importing, return here and use Recheck ERP imports (or Recheck saved preview). No need to upload the same pendency file again within one hour."}),
            pv.counts.snapshotMissingMaster>0 && i(V,{kind:"warn",children:["Missing Order Book lines stay out of the plan. Import them to include them in a later plan. ",i("a",{href:"/imports/orders-book",target:"_top",children:"Open Order Book import"})]}),
            pv.counts.snapshotActiveReview>0 && i(V,{kind:"warn",children:`${P(pv.counts.snapshotActiveReview)} current ERP orders require review. Eligible orders can proceed. Download the reconciliation for details.`}),
            i("details",{class:"pendency-examples",children:[i("summary",{children:"Preview order examples (expand)"}),i("div",{class:"tablewrap",children:i("table",{class:"t small",children:[i("thead",{children:i("tr",{children:["Order ID","ERP balance","Status","Reason"].map(h=>i("th",{children:h}))})}),i("tbody",{children:pv.examples.map(w=>i("tr",{children:[i("td",{children:w.oid}),i("td",{children:w.erpBalance??"—"}),i("td",{children:w.status}),i("td",{children:w.reason})]}))})]})})]}),
            pl && i("section",{class:"pendency-confirm col gap12","aria-label":"Draft machine plan",children:[
              i("h3",{children:"Draft machine plan — planning only"}),
              i("div",{class:"small muted",children:"Make a draft machine plan now. A draft does not reserve stock or issue any lot."}),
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
                ]}):i(V,{kind:"warn",children:"No lots could be placed on machines. Check the missing ERP details and the machine settings."})
              ]})
            ]}),
            pl && i("section",{class:"pendency-confirm col gap12","aria-label":"Confirm ERP snapshot",children:[
              i("h3",{children:"Confirm ERP snapshot"}),
              i("div",{class:"small muted",children:"You can select the confirmations independently. They do not override missing imports or approve production. Check only statements that are true."}),
              i("label",{class:"pendency-check",children:[i("input",{id:"pendency-scope",type:"checkbox",disabled:!!v,checked:complete,onChange:e=>setComplete(e.target.checked)}),i("span",{children:"This ERP report includes all pending orders, also the old ones."})]}),
              i("label",{class:"pendency-check",children:[i("input",{id:"pendency-history",type:"checkbox",disabled:!!v,checked:fullHistory,onChange:e=>setFullHistory(e.target.checked)}),i("span",{children:"Dispatch and Closed Job Cards are uploaded up to this report date, and the full Open Job Cards report is uploaded."})]}),
              i("label",{class:"col gap8 small",children:["Actual history start date (both dispatch and closed cards)",i("input",{id:"pendency-history-from",class:"input",type:"date",value:historyFrom,max:previewDay,disabled:!!v,onInput:e=>setHistoryFrom(e.target.value),onChange:e=>setHistoryFrom(e.target.value)}),"Enter the later of the two verified export start dates; do not use the report date unless both histories actually start that day."]}),
              i("div",{id:"pendency-confirm-status",role:"status","aria-live":"polite",class:"col gap8",children:confirmReasons.length ? [
                i(V,{kind:"warn",children:[i("b",{children:"Confirmation not ready"}),i("ul",{class:"pendency-reasons",children:confirmReasons.map(reason=>i("li",{children:reason}))})]}),
                pv.confirmationError && i("div",{class:"row wrap gap8",children:[
                  i("a",{class:"btn ghost",href:"/imports/job-cards-opening",target:"_top",children:"Open Job Cards import"}),
                  i("a",{class:"btn ghost",href:"/imports/job-cards-closing",target:"_top",children:"Closed Job Cards import"}),
                  i("a",{class:"btn ghost",href:"/imports/dispatch",target:"_top",children:"Dispatch Register import"})
                ]})
              ] : i("div",{class:"small",children:"Ready to confirm. Some orders may still need a check before they can be issued."})}),
              i("div",{class:"row wrap gap8",children:[i(U,{kind:"primary",disabled:!canConfirm,"aria-describedby":"pendency-confirm-status",onClick:confirm,children:v==="Confirming ERP pendency..."?"Confirming...":"Confirm snapshot"}),i(U,{disabled:!!v,onClick:recheck,children:"Recheck ERP imports"}),i(U,{disabled:!!v,onClick:()=>{setPv(null);setDraft(null);setComplete(false);setFullHistory(false);setHistoryFrom("")},children:"Close preview"})]})
            ]})
          ]}),
          (pl || p.role === "director") && i("a",{class:"btn ghost",href:"/api/nath/reconciliation.xlsx"+(pv?"?preview="+encodeURIComponent(pv.preview.id):""),children:pv?"Download preview reconciliation (Excel)":"Download active reconciliation (Excel)"})
        ]})
      ]}),
      x.ordersFrom !== "upload" && i("details", {
        class: "card nath-advanced legacy-source-details",
        children: [
          i("summary",{class:"hd",children:"Legacy NathColor data"}),
          i("div", {
            class: "card",
            children: [
              i("div", { class: "hd", children: [i("h3", { class: "grow", children: "Orders and job cards" }),
                pl && i("a",{class:"btn ghost",href:"#/nath",children:"Planning Data"})] }),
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
                i("a",{class:"btn ghost",href:"/stock/greige",target:"_top",children:"View stock"})] }),
              i("div", {
                class: "bd col gap8",
                children: !gd
                    ? i(S, { icon: "box", title: "U-2 Greige Stock", children: "Generate the plan to use the latest stock saved in NathColor." })
                    : i(X, {
                        children: [
                          i("div", { class: "small muted", children: ["Taken ", hi(gd.at), " · a new stock in NathColor is taken by itself"] }),
                          i("div", {
                            class: "grid g2 small",
                            children: [num(`U-2 rows · ${R(gk.u2Kg)} kg`, gk.u2),
                              gk.unmapped > 0 && num("U-2 names without an ERP name", gk.unmapped)],
                          }),
                          (gd.warnings || []).map((w) => i(V, { kind: "warn", children: w })),
                          i("a", { class: "small", href: "/stock/greige", target:"_top", children: "Open Greige Stock" }),
                        ],
                      }),
              }),
            ],
          }),
        ],
      }),
      i("details", {class:"card nath-advanced planning-advanced-group",children:[i("summary",{class:"hd",children:i("h3",{children:"Advanced settings & import history"})}),i("div",{class:"bd col gap8",children:[
      i("details", {
        class: "card nath-advanced",
        children: [
          i("summary", { class: "hd", children: i("h3", { children: "ERP import history" }) }),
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
      i("details", {
        class: "card nath-advanced",
        children: [
          i("summary", { class: "hd", children: i("h3", { children: "Weight calculation rules" }) }),
          i("div", {
            class: "bd col gap8 small",
            children: [
              i("div", { children: [i("b", { children: "1. ERP kg: " }), "a lot on an open job card - the job card's KGS; the rest of the order - the dyeing schedule's kg (kg per metre of the schedule), else the job cards' kg per metre."] }),
              i("div", { children: [i("b", { children: "2. No ERP kg: " }), `Use verified width and GSM for dimensional demand. The planning margin is calculated once for uncovered new work.`] }),
              i("div", { children: [i("b", { children: "3. Engineered (pairs): " }), "pairs per kg (Settings - ENGINE 10 pairs = 1 kg). KGS orders: the ordered kg."] }),
              pl && i("a", { href: "#/settings", children: "Change the % in Settings" }),
            ],
          }),
        ],
      }),
      pl &&
        i("details", {
          class: "card nath-advanced",
          children: [
            i("summary", { class: "hd", children: i("h3", { children: "Data source settings" }) }),
            i("div", {
              class: "bd col gap12",
              children: [
                i(N, { label: "Orders and job cards from", children: i(pi, { value: op.ordersFrom, onChange: (t) => setOpt({ ...op, ordersFrom: t }),
                  options: [["nathcolor", "NathColor"], ["upload", "ERP files (Today)"]] }) }),
                i(N, { label: "Diagnostic comparison lookback (days)", hint: "Legacy diagnostic comparison only. Confirmed ERP pendency mode checks all Order Book dates; historical production evidence is still required.",
                  children: i("input", { class: "input", inputMode: "numeric", style: { maxWidth: "120px" }, value: op.days, onInput: (t) => setOpt({ ...op, days: t.target.value }) }) }),
                i("label", { class: "row gap8 small", children: [i("input", { type: "checkbox", checked: op.erpKg, onChange: (t) => setOpt({ ...op, erpKg: t.target.checked }) }),
                  "Use the ERP kg (dyeing schedule / job cards) - off: every kg calculated"] }),
                i("div", { class: "row gap8", children: [i(U, { kind: "primary", disabled: !opt || !!v, onClick: save, children: "Save" }), opt && i(U, { onClick: () => setOpt(null), children: "Cancel" })] }),
              ],
            }),
          ],
        }),
      ]})]}),
    ],
  });
}
// Greige stock page: from NathColor
function NathStock({user:p}) {
  return i("div",{class:"row wrap gap8",children:[
    i("a",{class:"btn outline",href:"/imports/greige-stock-u2",children:"Update U-2 stock"}),
    p.role==="planner"&&i("a",{class:"btn ghost",href:"#/nath",children:"Planning Data"})
  ]});
}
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
      let q = await sendFile("/api/system/restore", body, { "x-file-name": encodeURIComponent(f[0].name), ...(gz ? { "x-gzip": "1" } : {}) });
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
var Op = {
    quality: { t: "Quality acceptance", i: "tracker", c: QualityPage },
    mes: { t: "MES execution", i: "tracker", c: MesPage },
    today: { t: "Today", i: "today", c: _a },
    machine: { t: "Machine plan", i: "grid", c: Sa },
    issue: { t: "Issue plan", i: "issue", c: ir },
    closings: { t: "Dye-house closing", i: "closing", c: pr },
    orders: { t: "Dyeing Requirement", i: "orders", c: nr },
    lots: { t: "Lots", i: "lots", c: vr },
    holds: { t: "Holds", i: "hold", c: dr },
    preplan: { t: "Pre-plan", i: "pin", c: PrePlanWorkspace },
    calendar: { t: "Calendar", i: "calendar", c: ()=>i(PlanCalendar,{useRead:B,formatDate:I}) },
    dashboard: { t: "Dashboard", i: "chart", c: hr },
    tracker: { t: "Tracker", i: "tracker", c: gr },
    downloads: { t: "Downloads", i: "download", c: br },
    machines: { t: "Machines", i: "machine", c: kr },

    colours: { t: "Colours", i: "colour", c: $r },
    settings: { t: "Settings", i: "settings", c: Jr },

    nath: { t: "Planning Data", i: "data", c: NathPage },
    system: { t: "Data & backup", i: "data", c: Yr },
    greige: { t: "Lot making & greige", i: "roll", c: Da },
    labdip: { t: "Lab dip", i: "flask", c: ja },
    finishing: { t: "Finishing", i: "ruler", c: Ea },
    redye: { t: "Re-dye list", i: "repeat", c: ua },
    jobwork: { t: "Jobwork", i: "truck", c: Or },
    live: { t: "Live board", i: "tv", c: Ep },
    rules: { t: "Rules", i: "rules", c: RulesPage },
    compare: { t: "Compare with Excel", i: "data", c: Cmpx },
  },
  Ir = {
    planner: [
      ["Daily", ["today", "nath", "machine", "issue", "closings", "live"]],
      ["Stages", ["greige", "stock", "labdip", "finishing", "redye"]],
      [
        "Plan",
        ["orders", "lots", "preplan", "rules", "holds", "jobwork", "calendar"],
      ],
      ["Reports", ["dashboard", "tracker", "downloads", "compare"]],
      [
        "Setup",
        ["machines", "colours", "settings", "system"],
      ],
    ],
    director: [
      ["Overview", ["dashboard", "live", "machine", "calendar"]],
      [
        "Details",
        [
          "orders",
          "lots",
          "preplan",
          "rules",
          "holds",
          "issue",
          "closings",
          "greige",
          "stock",
          "labdip",
          "finishing",
          "redye",
          "jobwork",
          "tracker",
          "downloads",
          "nath",
        ],
      ],
    ],
    dyehouse: [
      ["Dye house", ["closings", "machine", "live", "redye", "tracker", "stock", "jobwork"]],
    ],
    merch: [
      ["My customers", ["orders", "lots", "preplan", "holds", "dashboard", "stock"]],
    ],
    greige: [["Greige", ["greige", "stock", "live", "jobwork"]]],
    lab: [["Lab", ["labdip", "live", "stock"]]],
    finishing: [["Finishing", ["finishing", "redye", "live", "stock"]]],
    quality: [["Quality", ["quality"]]],
  },
  Eo = {
    planner: ["today", "machine", "issue", "closings", "orders"],
    director: ["dashboard", "live", "machine", "orders"],
    dyehouse: ["closings", "machine", "live", "tracker"],
    merch: ["orders", "lots", "holds", "dashboard"],
    greige: ["greige", "stock", "live"],
    lab: ["labdip", "live"],
    finishing: ["finishing", "redye", "live"],
  },
  yr = {
    planner: "nath",
    director: "dashboard",
    dyehouse: "closings",
    merch: "orders",
    greige: "greige",
    lab: "labdip",
    finishing: "finishing",
    quality: "quality",
  },
  Gp = {
    orders: "My orders",
    lots: "My lots",
    preplan: "My pre-plan",
    holds: "Hold requests",
    dashboard: "My dashboard",
  },
  pn = new Set(["dyehouse", "greige", "lab", "finishing"]),
  an = {
    "Dye-house closing": "Closing",
    "Issue plan": "Issue",
    "Lot making & greige": "Lot making",
    "Live board": "Live",
    "Re-dye list": "Re-dye",
    "Greige stock": "Stock",
  };
const nathEmbedded = true;

// TV presentation is a route within the authenticated app. Mark the host only
// while an authorized live board is mounted. The outer shell then releases its space.
function TvWorkspace({root}) {
  const [fullscreen,setFullscreen]=Z(false),[notice,setNotice]=Z('');
  const host=root.getRootNode().host;
  const leave=()=>ci(liveBoardPath(false));
  const fullscreenRef=Ki(false);
  useLayoutEffect(()=>{
    host.dataset.tvMode='true';
    const sync=()=>{fullscreenRef.current=document.fullscreenElement===host;setFullscreen(fullscreenRef.current);};
    const key=event=>{if(event.key==='Escape'&&!fullscreenRef.current&&!document.fullscreenElement){event.preventDefault();leave();}};
    document.addEventListener('fullscreenchange',sync);
    document.addEventListener('keydown',key);
    sync();
    return()=>{
      delete host.dataset.tvMode;
      document.removeEventListener('fullscreenchange',sync);
      document.removeEventListener('keydown',key);
      if(document.fullscreenElement===host)document.exitFullscreen?.().catch(()=>{});
    };
  },[host]);
  const toggleFullscreen=async()=>{
    setNotice('');
    try{
      if(document.fullscreenElement===host)await document.exitFullscreen();
      else if(document.fullscreenElement) setNotice('Exit the other fullscreen view first.');
      else if(host?.requestFullscreen)await host.requestFullscreen();
      else setNotice('Browser fullscreen is unavailable; TV view is still active.');
    }catch{setNotice('Fullscreen was not allowed by the browser. TV view is still active.');}
  };
  const controls=i('div',{class:'tv-control-actions',children:[
    i('button',{type:'button',class:'btn outline small',onClick:toggleFullscreen,children:fullscreen?'Exit fullscreen':'Fullscreen'}),
    i('button',{type:'button',class:'btn outline small',onClick:leave,children:'Exit TV mode'})
  ]});
  return i('div',{class:'integrated-tv planner-scroll',children:i(Ep,{tv:true,controls,
    notice:notice&&i('p',{role:'status',class:'clean-alert tv-control-notice',children:notice})})});
}
// One integrated React workspace, with the existing API role restrictions and routes.
function PlannerShell({user,app,route,root}) {
  const toast=u();
  const roles = user.plannerRoles || [user.role];
  const {owners}=useOwners();
  const editRole = {orders:'merch',greige:'greige',labdip:'lab',closings:'dyehouse',finishing:'finishing',quality:'quality',preplan:'merch'}[route.page];
  const role = !roles.includes('planner') && editRole && roles.includes(editRole) ? editRole : user.role;
  const viewRole = user.globalView && !roles.includes('planner') && role !== editRole ? 'director' : role;
  const viewUser = {...user,owners,role:viewRole,canSeeRequests:roles.some(item=>['planner','director','merch'].includes(item))};
  const base=(Ir[role]||[]).map(([name,pages])=>[name,name==='Daily'&&pages.includes('nath')?['nath',...pages.filter(id=>id!=='nath')]:pages]);
  const groups = base.map(([name,pages])=>[name==='My customers'?'Planning':name,pages.filter(id=>id!=='users' && (id!=='system'||user.admin))]).filter(([,pages])=>pages.length);
  if (user.globalView) {
    const readPages=['today','machine','issue','orders','lots','preplan','rules','holds','calendar','dashboard','tracker','nath',
      'greige','labdip','finishing','redye','jobwork','live','quality','mes','closings','machines','colours','settings','compare'];
    const current=new Set(groups.flatMap(([,pages])=>pages));
    const additional=readPages.filter(id=>!current.has(id));
    if (additional.length) groups.push(['Operational views',additional]);
  }
  if (!user.canExport) {
    for (const group of groups) group[1]=group[1].filter(id=>id!=='downloads');
  }
  const allowed=new Set([...groups.flatMap(([,pages])=>pages)]);
  const page=route.page || yr[user.role];
  const title=id=>!user.globalView&&user.role==='merch'&&Gp[id]?Gp[id]:Op[id].t;
  s(()=>Ha(change=>{
    if(change.what==='holdreq'&&user.role==='planner')toast('A merchandiser sent a hold request - see Holds.');
  }),[user.id,user.role]);
  useLayoutEffect(()=>{ji();},[page,route.args.join('/'),route.q.toString()]);
  if(!page||!Object.hasOwn(Op,page))return i(S,{title:'Page not found'});
  if(!allowed.has(page))return i(S,{title:'Planner access restricted',children:'Contact your administrator.'});
  const tv=page==='live'&&route.q.get('tv')==='1';
  if(tv)return i(up,{children:i(TvWorkspace,{root})});
  return i(up,{children:i('div',{class:'planner-scroll'+(route.embedded?' planner-inline':'')+(user.canExport?'':user.nathRoles?.includes('merch')?' planner-merch-export':' planner-view-only-export'),children:[
    !route.embedded&&i('header',{class:'planner-heading noprint',children:[
      i('div',{class:'planner-title',children:i('h1',{children:title(page)})}),
      null
    ]}),
    i(route.embedded?'section':'main',{class:'content planner-content',children:i(Op[page].c,{user:viewUser,route:{...route,page},app},page+owners)})
  ]})});
}
export function PlannerRuntime({route,onNavigate,onNavigateHost,root}) {
  const [session,setSession]=Z(null),[error,setError]=Z('');
  const refresh=Ua(async()=>{
    const response=await L('/api/session');
    if(response?.ok===false){setError(response.error||'Unable to load planner session.');setSession(null);return;}
    if(response?.nath)nathMode(response.nath);
    setError('');setSession(response);
  },[]);
  useLayoutEffect(()=>{
    plannerRoot=root;navigatePlanner=onNavigate;navigateHost=onNavigateHost;
    return ()=>{ji();if(ti){ti.remove();ti=null;}for(const event of ['scroll','resize','blur','hashchange','pointercancel'])window.removeEventListener(event,ji,true),window.removeEventListener(event,ji,false);plannerRoot=null;navigatePlanner=()=>{};navigateHost=()=>{};};
  },[root,onNavigate,onNavigateHost]);
  s(()=>{refresh();Qa(refresh);return()=>{sharedReads.clear();Qa(()=>{});};},[refresh]);
  if(error)return i('div',{class:'planner-request card pad',children:[i('h2',{children:'Planner unavailable'}),i('p',{children:error}),i(U,{onClick:refresh,children:'Retry'})]});
  if(!session)return i(T,{text:'Loading dyeing planner…'});
  if(!session.user)return i('div',{class:'planner-request card pad',children:[i('h2',{children:session.nath?.blocked?'Planner access restricted':'Session expired'}),i('p',{children:session.nath?.blocked||'Sign in again with your NathColor account.'}),!session.nath?.blocked&&i('a',{href:'/login?next='+encodeURIComponent(PLANNER_BASE),class:'btn primary',children:'Sign in'})]});
  return i(PlannerRoute.Provider,{value:route,children:i(Ca,{children:i(Suspense,{fallback:i(T,{text:"Loading…"}),children:i(PlannerShell,{user:session.user,app:session.app,route,root})})})});
}
export { i as element, T as Loading };
