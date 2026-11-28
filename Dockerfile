# Backend image (works on Render, Railway, Fly.io, any VPS). Mount a volume at /data to keep the database.
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py .
COPY static ./static
ENV ERP_DB=/data/grocery.db PORT=8000
RUN mkdir -p /data
EXPOSE 8000
CMD gunicorn app:app --workers 1 --threads 4 --bind 0.0.0.0:$PORT
