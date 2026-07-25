import sys
from pathlib import Path

# tests/ sits next to protean/, not inside it — make both importable when
# running `pytest tests` from the repo root.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
