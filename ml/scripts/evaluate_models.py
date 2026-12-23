from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import json
from src.config import MODELS, REPORT
from src.evaluation import report

report(json.loads((MODELS / "model_metadata.json").read_text())["metrics"])
print(
    (REPORT / "evaluation_report.md")
    .read_text(encoding="utf8")
    .split("## Visual")[0]
    .encode("ascii", "replace")
    .decode()
)
