from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score
from .feature_engineering import CL
from .data_preprocessing import pipeline
from .config import SEED


def train(c):
    models = {}
    inertia = {}
    sil = {}
    for k in range(1, len(c)):
        model = pipeline(CL, KMeans(n_clusters=k, n_init=30, random_state=SEED)).fit(
            c[CL]
        )
        models[k] = model
        inertia[k] = model[-1].inertia_
        if k > 1:
            sil[k] = silhouette_score(model[0].transform(c[CL]), model[-1].labels_)
    k = max(sil, key=sil.get)
    labels = models[k][-1].labels_
    profiles = c.groupby(labels).mean().round(4)
    return models[k], dict(
        k=k,
        inertia=inertia,
        silhouette=sil,
        assignments=dict(zip(c.index, labels.tolist())),
        profiles=profiles.to_dict("index"),
    )
