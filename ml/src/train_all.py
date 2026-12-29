import json, joblib, sklearn
from datetime import datetime, timezone
from threadpoolctl import threadpool_limits
from . import regression, classification, clustering, visualization
from .config import MODELS, OUT, VERSION, RAW, SEED
from .data_validation import read
from .feature_engineering import prepare, PAY, ATT, CL
from .evaluation import report


def analyze():
    frames = read()
    h, z, x, c = prepare(*frames)
    visualization.eda(*frames, h)
    return z, x, c


def train():
    z, x, c = analyze()
    with threadpool_limits(limits=1):
        reg, r, t, pred = regression.train(z)
        clf, b = classification.train(x)
        km, k = clustering.train(c)
    t[["dept", "period", "target"]].assign(**pred).to_csv(
        OUT / "forecasts.csv", index=False
    )
    c.assign(cluster=km.predict(c[CL])).to_csv(OUT / "assignments.csv")
    metrics = dict(payroll=r, attendance=b, clustering=k)
    MODELS.mkdir(exist_ok=True)
    meta = dict(
        version=VERSION,
        trained=datetime.now(timezone.utc).isoformat(),
        source="Synthetic 2025",
        seed=int((RAW / "seed.txt").read_text()),
        random_state=SEED,
        sklearn=sklearn.__version__,
        features=dict(payroll=PAY, attendance=ATT, clustering=CL),
        targets=dict(
            payroll="Next department net INR",
            attendance="Injected defect requiring review",
            clustering="Unsupervised",
        ),
        metrics=metrics,
        split="Train to Aug, select Sep-Oct, refit through Oct, test Nov-Dec 2025. Cluster all months.",
        estimators={},
    )
    for n, p in [("payroll", reg), ("attendance", clf), ("clustering", km)]:
        meta["estimators"][n] = p[-1].get_params()
        joblib.dump(p, MODELS / f"{n}_pipeline.joblib", compress=3)
    (MODELS / "model_metadata.json").write_text(
        json.dumps(meta, indent=2, allow_nan=False)
    )
    visualization.plots(t, pred, r, clf, b, c, k)
    report(metrics)
    print(r, b["selected"], k["silhouette"])
