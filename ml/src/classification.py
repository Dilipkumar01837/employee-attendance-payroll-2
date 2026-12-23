from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import classification_report, confusion_matrix, f1_score
from .config import SEED
from .feature_engineering import ATT
from .data_preprocessing import pipeline, split


def train(df):
    tr, v, t = split(df)
    models = {
        "Tree": DecisionTreeClassifier(max_depth=7, random_state=SEED),
        "Forest": RandomForestClassifier(
            n_estimators=60, max_depth=10, random_state=SEED
        ),
    }
    val = {}
    results = {}
    for name, m in models.items():
        model = pipeline(ATT, m, "state").fit(tr[ATT], tr.review)
        val[name] = f1_score(v.review, model.predict(v[ATT]), zero_division=0)
        fit = df[df.period < "2025-11"]
        models[name] = model.fit(fit[ATT], fit.review)
        p = model.predict(t[ATT])
        results[name] = dict(
            report=classification_report(
                t.review, p, output_dict=True, zero_division=0
            ),
            matrix=confusion_matrix(t.review, p, labels=[0, 1]).tolist(),
        )
    best = max(models, key=val.get)
    return models[best], dict(
        selected=best, validation_f1=val, test=results, sizes=list(map(len, [tr, v, t]))
    )
