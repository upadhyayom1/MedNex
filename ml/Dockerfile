FROM python:3.12-slim-bookworm

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY requirements.txt ./
RUN python -m pip install --no-cache-dir --only-binary=:all: -c requirements.txt \
    fastapi uvicorn httpx pydantic numpy pandas scikit-learn scipy joblib google-genai

RUN useradd --create-home mednex
COPY --chown=mednex:mednex src/ src/
COPY --chown=mednex:mednex artifacts/ artifacts/

USER mednex
RUN python -c "from src.api.main import app"
EXPOSE 8000
CMD ["python", "-m", "uvicorn", "src.api.main:app", "--host", "0.0.0.0", "--port", "8000"]
