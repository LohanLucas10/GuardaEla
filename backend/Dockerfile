FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

RUN mkdir -p /data/media

ENV DATABASE_URL=sqlite:////data/guardaela.db
ENV MEDIA_ROOT=/data/media
ENV ENABLE_INPROC_SWEEPER=false

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
