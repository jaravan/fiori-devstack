.PHONY: odata-up odata-down mock-data start-odata start-poapp start-compose stop-compose reset-books k8s-images k8s-deploy k8s-gateway-controller k8s-clean k8s-up k8s-down

PORT ?= 3000
APP_PORT ?= 8080
APP_V4_PORT ?= 8081
# The draft sample's app (frontend/booksapp), served by its own OData server on models/BooksSrv
APP_BOOKS_PORT ?= 8082
# The analytics sample's app (frontend/salesapp), served by its own OData server on models/SalesSrv
APP_SALES_PORT ?= 8083
# MODEL, the folder under models/ to serve (make k8s-up MODEL=YourSrv), and
# ODATA_PROVA_VERSION, the version of the OData server: defaults shared with docker-compose.yml
include .env
# Rows the server generates for each entity set of the model without a data file (0: none),
# on Docker (odata-up, start-compose), and the rows make mock-data writes. Kubernetes uses
# the server's default of 20 (docs/kubernetes.md)
MOCK_ROWS ?= 20
# Kustomize overlay under k8s/overlays for k8s-deploy and k8s-clean: local (port-forward to
# reach the apps), nodeport, published (your images on GHCR), gateway or nodeport-gateway (both need
# make k8s-gateway-controller once). k8s-up picks nodeport or nodeport-gateway itself.
OVERLAY ?= local
ENVOY_GATEWAY_VERSION ?= v1.9.2
# The local kind cluster of make k8s-up. Kubernetes 1.34 still runs on cgroup v1 hosts (like
# older WSL setups) and is supported by Envoy Gateway, so the same cluster can run the Gateway.
KIND_CLUSTER ?= fiori
KIND_NODE_IMAGE ?= kindest/node:v1.36.4
# Namespace the manifests deploy into (k8s/base/kustomization.yaml)
NS := fiori
# The images built here. Tags must match docker-compose.yml and the Deployments in k8s/base; the
# server image is pulled from GHCR by the cluster itself
IMAGES := po-odata-model:1.0.0 po-fiori-app:1.0.0 po-fiori-app-v4:1.0.0 books-odata-model:1.0.0 books-fiori-app:1.0.0 \
	sales-odata-model:1.0.0 sales-fiori-app:1.0.0
# Compose builds the apps; the model images are only used by Kubernetes
BUILD := docker compose build && docker build -q -t po-odata-model:1.0.0 --build-arg MODEL=$(MODEL) models \
	&& docker build -q -t books-odata-model:1.0.0 --build-arg MODEL=BooksSrv models \
	&& docker build -q -t sales-odata-model:1.0.0 --build-arg MODEL=SalesSrv models
# minikube with containerd (its default runtime) has no Docker daemon for docker-env: build
# inside the cluster instead (BuildKit takes build args as opt=build-arg:NAME=value)
MINIKUBE_BUILD := minikube image build -t po-fiori-app:1.0.0 frontend/poapp \
	&& minikube image build -t po-fiori-app-v4:1.0.0 frontend/poappv4 \
	&& minikube image build -t books-fiori-app:1.0.0 frontend/booksapp \
	&& minikube image build -t sales-fiori-app:1.0.0 frontend/salesapp \
	&& minikube image build -t po-odata-model:1.0.0 --build-opt=opt=build-arg:MODEL=$(MODEL) models \
	&& minikube image build -t books-odata-model:1.0.0 --build-opt=opt=build-arg:MODEL=BooksSrv models \
	&& minikube image build -t sales-odata-model:1.0.0 --build-opt=opt=build-arg:MODEL=SalesSrv models

# Only the OData server, on Docker (make start-compose also starts the Fiori apps)
odata-up:
	@MODEL=$(MODEL) MOCK_ROWS=$(MOCK_ROWS) PORT=$(PORT) docker compose up -d --wait po-odata-server
	@echo "OData V2: http://localhost:$(PORT)/odata/v2/$(MODEL)/"
	@echo "OData V4: http://localhost:$(PORT)/odata/v4/$(MODEL)/"

odata-down:
	docker compose down

# Writes the mock data of models/$(MODEL) to its data/ folder, for the entity sets without a
# data file (existing files are kept), so you can edit it
mock-data:
	@docker run --rm --user "$$(id -u):$$(id -g)" -v "$(CURDIR)/models/$(MODEL):/model" \
	  ghcr.io/jaravan/odata-prova:$(ODATA_PROVA_VERSION) node mock-data.js /model $(MOCK_ROWS)

# The OData server without Docker (needs Node.js 22 or later)
start-odata:
	PORT=$(PORT) MOCK_ROWS=$(MOCK_ROWS) npx --yes odata-prova@$(ODATA_PROVA_VERSION) models/$(MODEL)

start-poapp:
	cd frontend/poapp && yarn run start

# The OData server and the Fiori apps (with the draft and analytics samples and their servers), on
# Docker: the quick start of the README
start-compose:
	@docker compose build -q
	@MODEL=$(MODEL) MOCK_ROWS=$(MOCK_ROWS) PORT=$(PORT) APP_PORT=$(APP_PORT) APP_V4_PORT=$(APP_V4_PORT) \
	  APP_BOOKS_PORT=$(APP_BOOKS_PORT) APP_SALES_PORT=$(APP_SALES_PORT) docker compose up -d --wait
	@echo "Fiori app V2: http://localhost:$(APP_PORT)/index.html"
	@echo "Fiori app V4: http://localhost:$(APP_V4_PORT)/index.html"
	@echo "Draft sample: http://localhost:$(APP_BOOKS_PORT)/index.html"
	@echo "Analytics:    http://localhost:$(APP_SALES_PORT)/index.html"
	@echo "OData V2:     http://localhost:$(PORT)/odata/v2/$(MODEL)/"
	@echo "OData V4:     http://localhost:$(PORT)/odata/v4/$(MODEL)/"

stop-compose:
	docker compose down

# Resets the draft sample to the data in models/BooksSrv/data, on Docker: deletes its database's
# volume, and every book saved in it, for good (to keep them, back them up first:
# models/BooksSrv/README.md). The rest of the stack keeps running. The app is restarted too, since
# its nginx looks up books-odata-server's address only once, at start.
reset-books:
	docker compose rm -sf books-fiori-app books-odata-server books-db
	@project=$$(docker compose config | sed -n 's/^name: //p'); \
	volume=$$(docker volume ls -q --filter label=com.docker.compose.project=$$project \
	  --filter label=com.docker.compose.volume=books-db-data); \
	if [ -n "$$volume" ]; then docker volume rm $$volume; fi
	@APP_BOOKS_PORT=$(APP_BOOKS_PORT) docker compose up -d --wait books-fiori-app
	@echo "Draft sample: http://localhost:$(APP_BOOKS_PORT)/index.html, with the sample data"

# overlays/local sets imagePullPolicy: Never, so the images must already be in the cluster.
# How they get there depends on the current kubectl context.
k8s-images:
	@ctx=$$(kubectl config current-context) || exit 1; \
	case "$$ctx" in \
	  minikube) \
	    if kubectl get nodes -o jsonpath='{.items[0].status.nodeInfo.containerRuntimeVersion}' | grep -q '^docker'; \
	    then eval $$(minikube docker-env) && $(BUILD); else $(MINIKUBE_BUILD); fi ;; \
	  kind-*) $(BUILD) && kind load docker-image $(IMAGES) --name $${ctx#kind-} ;; \
	  docker-desktop) $(BUILD) ;; \
	  *) $(BUILD) && echo "Unknown context '$$ctx': load $(IMAGES) into the cluster yourself" ;; \
	esac

# Image tags do not change on a rebuild, so the Deployments are restarted to run what was
# just built (a different MODEL, new app code)
k8s-deploy:
	$(MAKE) --no-print-directory k8s-images
	kubectl apply -k k8s/overlays/$(OVERLAY)
	kubectl -n $(NS) rollout restart deployment/po-odata-server deployment/po-fiori-app deployment/po-fiori-app-v4 \
	  deployment/books-odata-server deployment/books-fiori-app deployment/sales-odata-server deployment/sales-fiori-app
	kubectl -n $(NS) rollout status deployment/po-odata-server --timeout=360s
	kubectl -n $(NS) rollout status deployment/po-fiori-app --timeout=180s
	kubectl -n $(NS) rollout status deployment/po-fiori-app-v4 --timeout=180s
	kubectl -n $(NS) rollout status statefulset/books-db --timeout=180s
	kubectl -n $(NS) rollout status deployment/books-odata-server --timeout=180s
	kubectl -n $(NS) rollout status deployment/books-fiori-app --timeout=180s
	kubectl -n $(NS) rollout status deployment/sales-odata-server --timeout=180s
	kubectl -n $(NS) rollout status deployment/sales-fiori-app --timeout=180s
	@if [ "$(OVERLAY)" = local ]; then \
	  echo "Fiori PO app:    kubectl -n $(NS) port-forward svc/po-fiori-app $(APP_PORT):8080, then http://localhost:$(APP_PORT)/index.html"; \
	  echo "Fiori PO app V4: kubectl -n $(NS) port-forward svc/po-fiori-app-v4 $(APP_V4_PORT):8080, then http://localhost:$(APP_V4_PORT)/index.html"; \
	  echo "Draft sample:    kubectl -n $(NS) port-forward svc/books-fiori-app $(APP_BOOKS_PORT):8080, then http://localhost:$(APP_BOOKS_PORT)/index.html"; \
	  echo "Analytics:       kubectl -n $(NS) port-forward svc/sales-fiori-app $(APP_SALES_PORT):8080, then http://localhost:$(APP_SALES_PORT)/index.html"; \
	fi

# Zero-setup Kubernetes: a local kind cluster (created once, reused after) with the apps on
# NodePorts mapped to localhost by k8s/kind-config.yml. Needs Docker, kubectl and kind.
# GATEWAY=1 also installs Envoy Gateway and puts the Gateway in front, on localhost:8090.
k8s-up:
	@kind get clusters 2>/dev/null | grep -qx $(KIND_CLUSTER) \
	  || kind create cluster --name $(KIND_CLUSTER) --image $(KIND_NODE_IMAGE) --config k8s/kind-config.yml
	kubectl config use-context kind-$(KIND_CLUSTER)
ifdef GATEWAY
	$(MAKE) --no-print-directory k8s-gateway-controller
	$(MAKE) --no-print-directory k8s-deploy OVERLAY=nodeport-gateway
	kubectl -n $(NS) wait gateway/fiori --for=condition=Programmed --timeout=3m
	kubectl -n envoy-gateway-system wait deployment \
	  -l gateway.envoyproxy.io/owning-gateway-name=fiori --for=condition=Available --timeout=3m
	@echo "Through the Gateway:"
	@echo "  Fiori PO app:    http://poapp.localhost:8090/index.html"
	@echo "  Fiori PO app V4: http://poappv4.localhost:8090/index.html"
	@echo "  Draft sample:    http://booksapp.localhost:8090/index.html"
	@echo "  Analytics:       http://salesapp.localhost:8090/index.html"
	@echo "  OData:           http://odata.localhost:8090/odata/v4/$(MODEL)/"
	@echo "Directly:"
	@echo "  Fiori PO app:    http://localhost:8080/index.html"
	@echo "  Fiori PO app V4: http://localhost:8081/index.html"
	@echo "  Draft sample:    http://localhost:8082/index.html"
	@echo "  Analytics:       http://localhost:8083/index.html"
else
	$(MAKE) --no-print-directory k8s-deploy OVERLAY=nodeport
	@echo "Fiori PO app:    http://localhost:8080/index.html"
	@echo "Fiori PO app V4: http://localhost:8081/index.html"
	@echo "Draft sample:    http://localhost:8082/index.html"
	@echo "Analytics:       http://localhost:8083/index.html"
endif

k8s-down:
	kind delete cluster --name $(KIND_CLUSTER)

# Envoy Gateway and the Gateway API CRDs, for OVERLAY=gateway. Once per cluster.
k8s-gateway-controller:
	kubectl apply --server-side -f https://github.com/envoyproxy/gateway/releases/download/$(ENVOY_GATEWAY_VERSION)/install.yaml
	kubectl -n envoy-gateway-system wait deployment/envoy-gateway --for=condition=Available --timeout=5m

k8s-clean:
	kubectl delete -k k8s/overlays/$(OVERLAY) --ignore-not-found