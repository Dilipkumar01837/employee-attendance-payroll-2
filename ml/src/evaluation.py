import json
import pandas as pd
from .config import REPORT, OUT


def report(m):
    (REPORT / "model_metrics.json").write_text(json.dumps(m, indent=2, allow_nan=False))
    r, b, k = m["payroll"], m["attendance"], m["clustering"]
    lines = [
        "# WorkForce AI | Synthetic evaluation",
        "Training ends in August. September and October select models. We refit through October and evaluate November and December using each preceding close. Counts below follow train, validation, test order.",
        f"## Payroll · {r['selected']} selected by validation MAE · {r['sizes']}",
        "| Model | Validation MAE | Test MAE | RMSE | R² |",
        "|---|---:|---:|---:|---:|",
    ]
    for n, s in r["test"].items():
        lines.append(
            f"| {n} | {r['validation'][n]['MAE']:,.2f} | {s['MAE']:,.2f} | {s['RMSE']:,.2f} | {s['R2']:.5f} |"
        )
    f = pd.read_csv(OUT / "forecasts.csv")
    err = f.target - f[r["selected"]]
    h = pd.read_csv(OUT / "department_month.csv")
    lines += [
        "",
        f"Mean actual minus selected forecast was INR {err.mean():,.2f}. Largest absolute error was INR {err.abs().max():,.2f} in {f.loc[err.abs().idxmax(),'dept']}. A positive residual means underprediction. Only 12 test totals are available. Large differences between departments can inflate pooled R².",
        "### January to December changes in net payroll",
    ]
    for d, g in h.groupby("dept"):
        lines.append(
            f"- {d} grew by {g.net.iloc[-1]/g.net.iloc[0]-1:.2%}."
            if g.net.iloc[-1] >= g.net.iloc[0]
            else f"- {d} fell by {1-g.net.iloc[-1]/g.net.iloc[0]:.2%}."
        )
    lines += [
        f"## Attendance · {b['selected']} selected by review F1 · {b['sizes']}",
        "| Model | Validation F1 | Precision | Recall | F1 | TN, FP, FN, TP |",
        "|---|---:|---:|---:|---:|---|",
    ]
    for n, res in b["test"].items():
        s = res["report"]["1"]
        lines.append(
            f"| {n} | {b['validation_f1'][n]:.5f} | {s['precision']:.5f} | {s['recall']:.5f} | {s['f1-score']:.5f} | {sum(res['matrix'],[])} |"
        )
    lines += [
        "",
        "The generator injects easily separable anomalies. High scores only describe those simulations. Full class reports are in model_metrics.json.",
        f"## Department groups · k = {k['k']} · silhouette {k['silhouette'].get(k['k'], k['silhouette'].get(str(k['k']))):.3f}",
    ]
    for i, row in k["profiles"].items():
        members = ", ".join(n for n, j in k["assignments"].items() if str(j) == str(i))
        lines.append(
            f"- Group {i} ({members}) averaged {row['employee_count']:.1f} staff per department, INR {row['average_net']:,.0f} per employee per month, {row['attendance_rate']:.2%} attendance and {row['mean_hours']:.2f} hours per completed shift."
        )
    lines += [
        "",
        "Six observations make these groups unstable. They describe departmental averages and cannot measure employee performance.",
        "## Visual evidence",
    ]
    lines.extend(
        f"![{p.stem}](visualizations/{p.name})"
        for p in sorted((REPORT / "visualizations").glob("*.png"))
    )
    (REPORT / "evaluation_report.md").write_text(
        "\n".join(lines) + "\n", encoding="utf8"
    )
