from sklearn.linear_model import LinearRegression
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, root_mean_squared_error, r2_score
from .config import SEED
from .feature_engineering import PAY
from .data_preprocessing import pipeline, split


def scores(y, p):
    return dict(
        MAE=mean_absolute_error(y, p),
        RMSE=root_mean_squared_error(y, p),
        R2=r2_score(y, p),
    )


def train(df):
    tr, v, t = split(df)
    models = {
        "Linear": LinearRegression(),
        "Forest": RandomForestRegressor(n_estimators=100, random_state=SEED),
    }
    pred = {"Persistence": t.last_net.to_numpy()}
    val = {"Persistence": scores(v.target, v.last_net)}
    for name, m in models.items():
        model = pipeline(PAY, m, "dept").fit(tr[PAY], tr.target)
        val[name] = scores(v.target, model.predict(v[PAY]))
        models[name] = model.fit(
            df.loc[df.period < "2025-11", PAY], df.loc[df.period < "2025-11", "target"]
        )
        pred[name] = model.predict(t[PAY])
    best = min(models, key=lambda n: val[n]["MAE"])
    return (
        models[best],
        dict(
            selected=best,
            validation=val,
            test={n: scores(t.target, p) for n, p in pred.items()},
            sizes=list(map(len, [tr, v, t])),
        ),
        t,
        pred,
    )
