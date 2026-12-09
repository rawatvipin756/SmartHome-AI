from fastapi import FastAPI

app = FastAPI(title="SmartHome AI API")

@app.get("/")
def home():
    return {
        "message": "SmartHome AI Backend is running!"
    }

@app.get("/health")
def health_check():
    return {
        "status": "healthy"
    }