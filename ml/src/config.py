from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw"
OUT = ROOT / "data/processed"
SAMPLE = ROOT / "data/sample"
REPORT = ROOT / "reports"
FIG = REPORT / "visualizations"
MODELS = ROOT / "models"
DEPTS = ["Engineering", "People", "Design", "Operations", "Marketing", "Finance"]
SEED = 42
VERSION = "1.0.0"
STATES = ["closed", "leave", "absent", "ongoing"]
