@echo off
echo Starting Badminton AI Backend...
.\venv\Scripts\python.exe -m uvicorn backend.main:app --reload
pause
