.PHONY: up down logs clean re

up:
	docker compose up --build --detach --wait
	@echo "LogosAI is running at http://localhost:5173"

logs:
	docker compose logs --follow

down:
	docker compose down

clean:
	rm -rf frontend/dist

re: down up
