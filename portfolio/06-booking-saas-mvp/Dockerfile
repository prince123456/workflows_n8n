FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app app
COPY static static
RUN useradd -m app && mkdir /data && chown app /data
USER app
ENV DB_PATH=/data/bookings.db
EXPOSE 8000
HEALTHCHECK CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/t/glow-surat/services')"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
