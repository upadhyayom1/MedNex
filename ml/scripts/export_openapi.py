"""Export the private internal FastAPI OpenAPI schema to ml/docs/openapi.internal.v1.json."""

from __future__ import annotations

import json
from pathlib import Path
import sys

ML_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ROOT) not in sys.path:
    sys.path.insert(0, str(ML_ROOT))

from src.api.main import create_app


def export_openapi(output_path: Path | None = None) -> Path:
    target = output_path or (ML_ROOT / "docs" / "openapi.internal.v1.json")
    app = create_app(service_token="schema-export-placeholder", enable_llm=False)
    schema = app.openapi()
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(schema, indent=2), encoding="utf-8")
    return target


if __name__ == "__main__":
    written = export_openapi()
    print(f"Wrote OpenAPI schema to {written}")
