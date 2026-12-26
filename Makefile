.PHONY: up down logs test

up:
	./start.sh

down:
	docker compose down

logs:
	docker compose logs -f

test:
	docker compose run --rm -v "$(CURDIR)/backend/test_solver.py:/app/test_solver.py:ro" backend python -m unittest -v test_solver.py
