import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from sklearn.metrics import ConfusionMatrixDisplay
import pandas as pd
import numpy as np
from .config import FIG
from .feature_engineering import CL


def chart(file, title, unit, draw):
    FIG.mkdir(parents=True, exist_ok=True)
    fig, ax = plt.subplots(figsize=(9, 5.4), layout="constrained")
    ax.set_axisbelow(True)
    ax.grid(axis="y", alpha=0.2)
    draw(ax)
    ax.set_title(title, loc="left", weight="bold", pad=14, color="#173456")
    ax.set_ylabel(unit)
    ax.set_xlabel(
        ax.get_xlabel() + "   •   WorkForce AI   /   synthetic 2025",
        color="#526777",
        labelpad=12,
    )
    fig.savefig(FIG / f"{file}.png", dpi=145)
    plt.close(fig)


def bars(key, title, unit, df):
    chart(
        key,
        title,
        unit,
        lambda ax: df.plot.bar(
            ax=ax, rot=15, colormap="viridis" if df.ndim == 2 else None
        ),
    )


def eda(e, a, l, p, h):
    bars("employees", "Department headcount", "Employees", e.dept.value_counts())
    chart(
        "payroll",
        "Employee monthly net pay",
        "Statements",
        lambda ax: ax.hist(p.net, bins=30, color="#187c80"),
    )
    bars(
        "attendance",
        "Observed shift states including duplicates",
        "Records",
        a.state.value_counts(),
    )
    bars("missing", "Missing attendance values by field", "Rows", a.isna().sum())
    chart(
        "trends",
        "Monthly net payroll by department",
        "Million INR",
        lambda ax: (h.pivot(index="month", columns="dept", values="net") / 1e6).plot(
            ax=ax, marker=".", rot=25
        ),
    )


def plots(t, pred, r, model, b, c, k):
    y = t.target.to_numpy()

    def actual(ax):
        ax.plot(y / 1e6, "ko-", label="Actual")
        for n, v in pred.items():
            ax.plot(v / 1e6, ".--", label=n)
        ax.set_xticks(
            range(len(t)),
            [d[:4] + " " + m[-2:] for d, m in zip(t.dept, t.period)],
            rotation=40,
        )
        ax.legend()

    chart(
        "forecast", "One-month forecasts by department and month", "Million INR", actual
    )

    def residual(ax):
        for n, v in pred.items():
            ax.scatter(v / 1e6, y - v, label=n)
        ax.axhline(0, color="black", lw=1)
        ax.set_xlabel("Forecast (million INR)")
        ax.legend()

    chart("residual", "Forecast residuals", "Actual minus forecast (INR)", residual)
    bars(
        "errors",
        "Held-out payroll errors",
        "INR",
        pd.DataFrame(r["test"]).T[["MAE", "RMSE"]],
    )
    for n, res in b["test"].items():
        chart(
            "matrix_" + n,
            n + " • attendance decisions",
            "Actual class",
            lambda ax: ConfusionMatrixDisplay(
                np.array(res["matrix"]), display_labels=["Valid", "Review"]
            ).plot(ax=ax, cmap="Blues", colorbar=False),
        )
    bars(
        "classification",
        "Review class on held-out records",
        "Score",
        pd.DataFrame({n: s["report"]["1"] for n, s in b["test"].items()}).T[
            ["precision", "recall", "f1-score"]
        ],
    )
    imp = pd.Series(
        model[-1].feature_importances_,
        index=[n.split("__")[-1] for n in model[0].get_feature_names_out()],
    )
    chart(
        "importance",
        b["selected"] + " • impurity importance",
        "Feature",
        lambda ax: imp.sort_values().plot.barh(ax=ax, color="#197e84"),
    )
    for key, unit in [
        ("inertia", "Within-cluster sum of squares"),
        ("silhouette", "Mean silhouette"),
    ]:
        chart(
            key,
            "Department clustering • " + key,
            unit,
            lambda ax: pd.Series(k[key]).plot(
                ax=ax, marker="o", xlabel="Number of clusters", xticks=list(k[key])
            ),
        )

    def scatter(ax):
        ax.scatter(
            c.average_net,
            c.mean_hours,
            c=list(k["assignments"].values()),
            cmap="viridis",
            s=110,
        )
        for d, row in c.iterrows():
            ax.annotate(
                f"{d} ({k['assignments'][d]})",
                (row.average_net, row.mean_hours),
                xytext=(5, 6),
                textcoords="offset points",
            )
        ax.margins(0.22)
        ax.set_xlabel("Mean monthly net (INR)")

    chart(
        "clusters",
        "Departments and cluster IDs • two of four features",
        "Mean hours",
        scatter,
    )
    center = pd.DataFrame(k["profiles"]).T[CL]
    bars(
        "profiles",
        "Cluster means relative to all departments",
        "Standard deviations",
        (center - c[CL].mean()) / c[CL].std(ddof=0),
    )
