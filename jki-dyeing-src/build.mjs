// HISTORY TOOL. It rebuilds the planner as it was first generated from app.src.js and the patches, for comparison only.
// The planner's source files are src/planner/*.js, *.jsx and *.css. Edit those directly: `npm run dev` and `npm run build`
// read them, and neither runs this tool. The Pre-plan, calendar, closing and re-dye screens exist only there.
// Output: jki-dyeing-src/build/planner (ignored by git). This tool never writes to src/. Needs Python 3.10 or later.
import { execFileSync } from "node:child_process";
import { copyFileSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = here + "build/planner/";
const py = process.env.PYTHON || (process.platform === "win32" ? "python" : "python3");
execFileSync(py, ["-X", "utf8", "-c", "import sys; sys.exit('Planner build needs Python 3.10 or later. Set PYTHON to its executable.') if sys.version_info < (3, 10) else None"], { stdio: "inherit" });
mkdirSync(out, { recursive: true });
copyFileSync(here + "app.src.js", here + "build/nath.src.js");
execFileSync(py, ["-X", "utf8", here + "patches/p9_nathcolor.py", here + "build/nath.src.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p10_workspace.py", here + "build/nath.src.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p11_stock_sync.py", here + "build/nath.src.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p12_workflow.py", here + "build/nath.src.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p13_latest_data.py", here + "build/nath.src.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p14_snapshot_verification.py", here + "build/nath.src.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p15_simple_workflow.py", here + "build/nath.src.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p16_actionable_review.py", here + "build/nath.src.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p17_combined_batches.py", here + "build/nath.src.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p18_jobcard_identity.py", here + "build/nath.src.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p19_batch_review.py", here + "build/nath.src.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p20_erp_workload.py", here + "build/nath.src.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p22_rules.py", here + "build/nath.src.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p23_lot_rules.py", here + "build/nath.src.js"], { stdio: "inherit" });
// Keep the generated runtime identical to the source tested by the UI regression suite.
execFileSync(process.execPath, ["--check", here + "build/nath.src.js"], { stdio: "inherit" });
const css = ["base.css", "nath.css"].map(name => readFileSync(here + name, "utf8").replaceAll("\r\n", "\n")).join("");
writeFileSync(here + "build/nath.css", css);
execFileSync(py, ["-X", "utf8", here + "patches/react_port.py", here + "build/nath.src.js", here + "build/planner", here + "build/nath.css"], { stdio: "inherit" });
// p21 (verified Job Card clubs) is written against the React output: applied after the port
execFileSync(py, ["-X", "utf8", here + "patches/p21_verified_clubs.py", out + "views.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p24_actionable_inputs.py", out + "views.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p25_factory_workflow.py", out + "views.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p26_fabric_review.py", out + "views.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p27_clean_ui.py", out + "views.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p28_file_back.py", out + "views.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p29_v5_production.py", out + "views.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p30_owner_policy.py", out + "views.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p31_mes.py", out + "views.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p32_planning_policy.py", out + "views.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p33_quality.py", out + "views.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p34_simple_import_ui.py", out + "views.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p37_machine_plan.py", out + "views.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p38_u2_issue.py", out + "views.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p39_closing_ui.py", out + "views.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p40_schedule_settings.py", out + "views.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p41_pendency_reconciliation.py", out + "views.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p42_workspace_access.py", out + "views.js"], { stdio: "inherit" });
execFileSync(py, ["-X", "utf8", here + "patches/p43_operator_workspaces.py", out + "views.js"], { stdio: "inherit" });
execFileSync(process.execPath, ["--check", out + "views.js"], { stdio: "inherit" });
console.log("Wrote the generated planner to jki-dyeing-src/build/planner. The source files in src/planner are not changed.");
