.PHONY: setup run dev clean

setup:
	pip install -r backend/requirements.txt

run:
	python -m uvicorn backend.app:app --host 0.0.0.0 --port 8000

dev:
	python -m uvicorn backend.app:app --host 0.0.0.0 --port 8000 --reload

clean:
	rm -rf tmp/uploads/*
	find . -type d -name __pycache__ -exec rm -rf {} +
