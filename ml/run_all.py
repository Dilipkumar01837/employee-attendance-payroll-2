from pathlib import Path
import subprocess, sys

if __name__ == "__main__":
    root = Path(__file__).resolve().parent
    for step in ["generate_data", "train_models", "evaluate_models", "run_predictions"]:
        subprocess.run([sys.executable, f"scripts/{step}.py"], cwd=root, check=True)
    subprocess.run(
        [sys.executable, "-m", "pytest", "tests", "-q"], cwd=root, check=True
    )
