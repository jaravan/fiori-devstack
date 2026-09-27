.PHONY: start-odata start-poapp dev-odata start-compose stop-compose k8s-images k8s-deploy k8s-clean

PORT ?= 3000
APP_PORT ?= 8080
APP_V4_PORT ?= 8081
# Folder under models/ to serve; also the service name (make k8s-deploy MODEL=YourSrv)
MODEL ?= PurchaseOrderSrv
# Tags must match docker-compose.yml and k8s/*-deployment.yml
IMAGES := po-odata-server:1.0.0 po-odata-model:1.0.0 po-fiori-app:1.0.0 po-fiori-app-v4:1.0.0
# Compose builds the server and apps; the model image is only used by Kubernetes
BUILD := docker compose build && docker build -q -t po-odata-model:1.0.0 --build-arg MODEL=$(MODEL) models

start-odata:
	cd odata-server && yarn run start

start-poapp:
	cd frontend/poapp && yarn run start

dev-odata:
	cd odata-server && yarn run dev

start-compose:
	docker compose up -d --build --wait
	@echo "odata:    		http://localhost:$(PORT)/odata/v2/$(MODEL)"
	@echo "odata v4: 		http://localhost:$(PORT)/odata/v4/$(MODEL)"
	@echo "Fiori PO app:    http://localhost:$(APP_PORT)/index.html"
	@echo "Fiori PO app V4: http://localhost:$(APP_V4_PORT)/index.html"

stop-compose:
	docker compose down

# The Deployments currently use imagePullPolicy: Never, so the images must already be in the cluster.
# How they get there depends on the current kubectl context.
k8s-images:
	@ctx=$$(kubectl config current-context) || exit 1; \
	case "$$ctx" in \
	  minikube) eval $$(minikube docker-env) && $(BUILD) ;; \
	  kind-*) $(BUILD) && kind load docker-image $(IMAGES) --name $${ctx#kind-} ;; \
	  docker-desktop) $(BUILD) ;; \
	  *) $(BUILD) && echo "Unknown context '$$ctx': load $(IMAGES) into the cluster yourself" ;; \
	esac

# Image tags do not change on a rebuild, so the Deployments are restarted to run what was
# just built (a different MODEL, new app code)
k8s-deploy:
	$(MAKE) --no-print-directory k8s-images
	kubectl apply -f k8s/
	kubectl rollout restart deployment/po-odata-server deployment/po-fiori-app deployment/po-fiori-app-v4
	kubectl rollout status deployment/po-odata-server --timeout=360s
	kubectl rollout status deployment/po-fiori-app --timeout=180s
	kubectl rollout status deployment/po-fiori-app-v4 --timeout=180s
	@echo "Fiori PO app:    kubectl port-forward svc/po-fiori-app $(APP_PORT):8080, then http://localhost:$(APP_PORT)/index.html"
	@echo "Fiori PO app V4: kubectl port-forward svc/po-fiori-app-v4 $(APP_V4_PORT):8080, then http://localhost:$(APP_V4_PORT)/index.html"

k8s-clean:
	kubectl delete -f k8s/ --ignore-not-found