from pathlib import Path
import sys

p = Path(sys.argv[1])
source = p.read_text(encoding="utf-8")
changes = {
    'var Op = {': 'var Op = {\n    quality: { t: "Quality acceptance", i: "tracker", c: QualityPage },',
    '    finishing: [["Finishing", ["finishing", "redye", "live", "stock"]]],':
        '    finishing: [["Finishing", ["finishing", "redye", "live", "stock"]]],\n    quality: [["Quality", ["quality"]]],',
    '    finishing: "finishing",': '    finishing: "finishing",\n    quality: "quality",',
    "  if(['planner','director','greige','dyehouse','lab','finishing'].includes(user.role))groups.push(['MES',['mes']]);":
        "  if(user.role==='planner')groups.push(['Quality',['quality']]);\n  if(['planner','director','greige','dyehouse','lab','finishing'].includes(user.role))groups.push(['MES',['mes']]);",
}
for original, replacement in changes.items():
    if original not in source:
        raise ValueError(f"Missing Quality integration point {original}")
    source = source.replace(original, replacement, 1)
p.write_text("import { QualityPage } from './quality-page.jsx';\n" + source, encoding="utf-8")
