import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { PlannerRuntime } from '@/planner/views';
import { plannerDestination, plannerRoute } from '@/planner/navigation';
import { PlanStatusBar } from '@/components/planning/plan-status';
import { captureReturnState, useWorkspaceScroll } from '@/components/ui/workspace-navigation';
import resultsStyles from '@/planner/production-results.css?url';
import plannerStyles from '@/planner/views.css?url';
import workspaceStyles from '@/planner/workspace.css?url';
import exceptionStyles from '@/planner/exceptions.css?url';
import floatingStyles from '@/components/ui/floating.css?url';
import { Component } from 'react';
import { inspect } from '@/utils/lazy-page';

class PlannerBoundary extends Component {
  state = {failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  componentDidCatch(error,info){console.error('[planner]',this.props.path,error,info?.componentStack);}
  componentDidUpdate(prev){if(this.state.failed && prev.path!==this.props.path)this.setState({failed:false});}
  render(){return this.state.failed?<div className="card pad" role="alert"><h2>Unable to display this planner section</h2><p>Your saved production data is unchanged.</p><button className="btn primary" onClick={()=>this.setState({failed:false})}>Retry</button></div>:this.props.children;}
}

/** React owns all planner views. Shadow DOM isolates the migrated stylesheet only;
 * it is not a second document, router, application, or login session. */
export default function JkiDyeingPage({page,embedded=false}) {
  const host = useRef(null);
  const [mount, setMount] = useState(null);
  const scrollPane=useCallback(()=>mount,[mount]);
  useWorkspaceScroll(scrollPane,'planner');
  const location = useLocation();
  const navigate = useNavigate();
  const route=page ? {page,args:[],q:new URLSearchParams(location.search),embedded} : plannerRoute(location);
  const navigatePlanner = useCallback(path => navigate(plannerDestination(path),{state:captureReturnState(location)}), [navigate,location]);
  const navigateHost = useCallback(path => navigate(path,{state:captureReturnState(location)}), [navigate,location]);
  useLayoutEffect(() => {
    const node = host.current;
    const shadow = node.shadowRoot || node.attachShadow({ mode: 'open' });
    // The host owns the shadow container; React owns the portal children.
    // Never remove those children before React runs its unmount cleanup.
    let root = shadow.querySelector('.planner-root');
    if (!root) {
      // Let the browser cache the shadow styles independently of the planner runtime.
      const styles = [plannerStyles, workspaceStyles, exceptionStyles, resultsStyles, floatingStyles].map(href=>{
        const link=document.createElement('link');
        link.rel='stylesheet';
        link.href=href;
        // Once more after a failure, with a fresh copy of the file.
        link.onerror=()=>{link.onerror=null;setTimeout(()=>void inspect(link.href).then(()=>link.isConnected&&link.replaceWith(link.cloneNode())),1000);};
        return link;
      });
      root = document.createElement('div');
      root.className = 'planner-root nath-embedded';
      root.dataset.theme = 'light';
      shadow.append(...styles, root);
    }
    setMount(root);
  }, []);
  return (
    <section className={'jki-workspace flex min-h-0 min-w-0 flex-col'+(embedded?' jki-inline':'')}
      aria-label={page==='jobwork'?'Jobwork workspace':'JKI Dyeing Planner workspace'}>
      {!embedded && ['orders','preplan','machine','calendar','lots'].includes(route.page) && <PlanStatusBar/>}
      <div ref={host} className="jki-react-host" />
      {mount && createPortal(<PlannerBoundary path={location.pathname + location.search}><PlannerRuntime route={route} onNavigate={navigatePlanner} onNavigateHost={navigateHost} root={mount} /></PlannerBoundary>, mount)}
    </section>
  );
}
