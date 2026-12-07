FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
COPY models ./models
COPY wsgi.py .
RUN useradd -m fruvanta && mkdir -p /app/uploads /app/instance && chown -R fruvanta /app
USER fruvanta
EXPOSE 5001
CMD ["gunicorn", "-w", "2", "-k", "gthread", "--threads", "4", "--preload", "-b", "0.0.0.0:5001", "--timeout", "90", "wsgi:app"]
