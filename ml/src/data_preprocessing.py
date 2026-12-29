from sklearn.pipeline import make_pipeline
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.impute import SimpleImputer


def pipeline(features, estimator, cat=None):
    transforms = [
        (
            "numeric",
            make_pipeline(SimpleImputer(strategy="median"), StandardScaler()),
            [k for k in features if k != cat],
        )
    ]
    if cat:
        transforms.append(
            (
                "category",
                make_pipeline(
                    SimpleImputer(strategy="most_frequent"),
                    OneHotEncoder(handle_unknown="ignore"),
                ),
                [cat],
            )
        )
    return make_pipeline(ColumnTransformer(transforms), estimator)


def split(df):
    train = df[df.period < "2025-09"]
    val = df[df.period.between("2025-09", "2025-10")]
    test = df[df.period > "2025-10"]
    if min(map(len, [train, val, test])) == 0:
        raise ValueError("Empty temporal partition")
    return train, val, test
