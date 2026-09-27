.PHONY: start-odata start-poapp dev-odata start-compose stop-compose start-poapp

PORT ?= 3000
APP_PORT ?= 8080
SERVICE_NAME ?= PurchaseOrderSrv

start-odata:
	cd odata-server && yarn run start

start-poapp:
	cd frontend/poapp && yarn run start

dev-odata:
	cd odata-server && yarn run dev

start-compose:
	docker compose up -d --build --wait
	@echo "odata:    		http://localhost:$(PORT)/odata/v2/$(SERVICE_NAME)"
	@echo "odata v4: 		http://localhost:$(PORT)/odata/v4/$(SERVICE_NAME)"
	@echo "Fiori PO app:    http://localhost:$(APP_PORT)/index.html"

stop-compose:
	docker compose down