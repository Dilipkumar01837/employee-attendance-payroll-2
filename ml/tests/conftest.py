import pytest
from src.config import RAW, MODELS
from src.data_generation import write
from src.train_all import train


@pytest.fixture(scope="session", autouse=True)
def artifacts():
    if not (RAW / "employees.csv").exists():
        write()
    if not (MODELS / "model_metadata.json").exists():
        train()
