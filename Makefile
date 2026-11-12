.PHONY: odata-up odata-down mock-data start-odata start-poapp start-compose stop-compose reset-books k8s-images k8s-deploy k8s-gateway-controller k8s-clean k8s-up k8s-down opa add-app

PORT ?= 3000
APP_PORT ?= 8080
APP_V4_PORT ?= 8081
# The analytics and draft samples' apps
APP_SPEND_PORT ?= 8082
APP_BOOKS_PORT ?= 8083
# The launchpad, with every app as a tile
LAUNCHPAD_PORT ?= 8084
# MODEL, ODATA_PROVA_VERSION and COMPOSE_PROFILES, shared with Compose
include .env
# The samples that are on, from COMPOSE_PROFILES. Per sample:
#   PREFIX     names its images, Services and app folder (frontend/<prefix>app)
#   MODEL      the model of its own OData server, if it has one (models/<MODEL>)
#   PORT       its app's port on Docker; KIND_PORT the same on kind (k8s/kind-config.yml)
#   NAME       its label in the URLs printed here
#   PAGE       the page those URLs open
comma := ,
SAMPLES := $(subst $(comma), ,$(COMPOSE_PROFILES))
# The samples with their own OData server
SERVER_SAMPLES = $(foreach s,$(SAMPLES),$(if $($(s)_MODEL),$(s)))
analytics_NAME := Analytics
analytics_PREFIX := spend
# None: it's on po-odata-server, with the purchase order apps
analytics_MODEL :=
analytics_PORT = $(APP_SPEND_PORT)
analytics_KIND_PORT := 8082
analytics_PAGE := index.html
draft_NAME := Draft sample
draft_PREFIX := books
draft_MODEL := BooksSrv
draft_PORT = $(APP_BOOKS_PORT)
draft_KIND_PORT := 8083
# In a sandbox launchpad: only its shell lets Fiori Elements ask Save / Keep Draft / Discard Draft
# when you leave an edited draft (frontend/booksapp/README.md)
draft_PAGE := test/flpSandbox.html\#booksapp-tile
# Generated rows per entity set without a data file (0: none). Docker and make mock-data only;
# Kubernetes uses the server's default of 20.
MOCK_ROWS ?= 20
# The overlay under k8s/overlays for k8s-deploy and k8s-clean. k8s-up picks its own.
OVERLAY ?= local
ENVOY_GATEWAY_VERSION ?= v1.9.2
# The kind cluster of make k8s-up. Keep the node image within Envoy Gateway's supported
# Kubernetes versions.
KIND_CLUSTER ?= fiori
KIND_NODE_IMAGE ?= kindest/node:v1.36.4
# Must match k8s/base/kustomization.yaml
NS := fiori
# The images built here. Tags must match docker-compose.yml and k8s/base. The cluster pulls the
# server image from GHCR itself.
IMAGES := po-odata-model:1.0.0 po-fiori-app:1.0.0 po-fiori-app-v4:1.0.0 fiori-launchpad:1.0.0 \
	$(foreach s,$(SAMPLES),$($(s)_PREFIX)-fiori-app:1.0.0) \
	$(foreach s,$(SERVER_SAMPLES),$($(s)_PREFIX)-odata-model:1.0.0)
# Compose builds the apps. The model images are for Kubernetes only.
BUILD := docker compose build && docker build -q -t po-odata-model:1.0.0 --build-arg MODEL=$(MODEL) models \
	$(foreach s,$(SERVER_SAMPLES),&& docker build -q -t $($(s)_PREFIX)-odata-model:1.0.0 --build-arg MODEL=$($(s)_MODEL) models)
# For minikube with containerd, which has no Docker daemon to build into.
# BuildKit takes build args as opt=build-arg:NAME=value.
MINIKUBE_BUILD := minikube image build -t po-fiori-app:1.0.0 frontend/poapp \
	&& minikube image build -t po-fiori-app-v4:1.0.0 frontend/poappv4 \
	&& minikube image build -t fiori-launchpad:1.0.0 frontend/launchpad \
	&& minikube image build -t po-odata-model:1.0.0 --build-opt=opt=build-arg:MODEL=$(MODEL) models \
	$(foreach s,$(SAMPLES),&& minikube image build -t $($(s)_PREFIX)-fiori-app:1.0.0 frontend/$($(s)_PREFIX)app) \
	$(foreach s,$(SERVER_SAMPLES),&& minikube image build -t $($(s)_PREFIX)-odata-model:1.0.0 --build-opt=opt=build-arg:MODEL=$($(s)_MODEL) models)
# The OPA test runner of make opa
UI5_TEST_RUNNER_VERSION ?= 5.14.2
# The apps added with make add-app, as <folder>:<port>. Each is frontend/<folder>, in the container
# and Service <folder without its "app" ending>-fiori-app, on localhost:<port> on Docker and kind,
# and <folder>.localhost:8090 through the Gateway. make add-app appends to this line.
ADDED_APPS :=
added_folder = $(word 1,$(subst :, ,$(1)))
added_port = $(word 2,$(subst :, ,$(1)))
added_service = $(patsubst %-,%,$(patsubst %app,%,$(call added_folder,$(1))))-fiori-app
IMAGES += $(foreach a,$(ADDED_APPS),$(call added_service,$(a)):1.0.0)
MINIKUBE_BUILD += $(foreach a,$(ADDED_APPS),&& minikube image build -t $(call added_service,$(a)):1.0.0 frontend/$(call added_folder,$(a)))
# The added apps with OPA tests, for make opa
ADDED_OPA = $(foreach a,$(ADDED_APPS),$(if $(wildcard frontend/$(call added_folder,$(a))/webapp/test/integration/opaTests.qunit.html),$(a)))
# make add-app runs in it, so it needs only Docker. Keep in sync with NODE_IMAGE in the apps'
# Dockerfiles.
ADD_APP_NODE_IMAGE ?= node:24.22.0-alpine3.24@sha256:44fce696f38ba8c987c4db89954051000bbd05ffd8d8659ba15ed4a8602e937f

# Only the OData server, on Docker
odata-up:
	@MODEL=$(MODEL) MOCK_ROWS=$(MOCK_ROWS) PORT=$(PORT) docker compose up -d --wait po-odata-server
	@echo "OData V2: http://localhost:$(PORT)/odata/v2/$(MODEL)/"
	@echo "OData V4: http://localhost:$(PORT)/odata/v4/$(MODEL)/"

odata-down:
	docker compose down

# Writes the generated rows of models/$(MODEL) to its data/ folder, to edit them.
# Entity sets that already have a file are skipped.
mock-data:
	@docker run --rm --user "$$(id -u):$$(id -g)" -v "$(CURDIR)/models/$(MODEL):/model" \
	  ghcr.io/jaravan/odata-prova:$(ODATA_PROVA_VERSION) node mock-data.js /model $(MOCK_ROWS)

# The OData server without Docker. Needs Node.js 22 or later.
start-odata:
	PORT=$(PORT) MOCK_ROWS=$(MOCK_ROWS) npx --yes odata-prova@$(ODATA_PROVA_VERSION) models/$(MODEL)

start-poapp:
	cd frontend/poapp && yarn run start

# The whole stack on Docker: the README's quick start
start-compose:
	@docker compose build -q
	@MODEL=$(MODEL) MOCK_ROWS=$(MOCK_ROWS) PORT=$(PORT) APP_PORT=$(APP_PORT) APP_V4_PORT=$(APP_V4_PORT) \
	  APP_SPEND_PORT=$(APP_SPEND_PORT) APP_BOOKS_PORT=$(APP_BOOKS_PORT) LAUNCHPAD_PORT=$(LAUNCHPAD_PORT) \
	  docker compose up -d --wait
	@echo "Launchpad:    http://localhost:$(LAUNCHPAD_PORT)/"
	@echo "Fiori app V2: http://localhost:$(APP_PORT)/index.html"
	@echo "Fiori app V4: http://localhost:$(APP_V4_PORT)/index.html"
	$(if $(SAMPLES),@printf '%-13s http://localhost:%s/%s\n' $(foreach s,$(SAMPLES),"$($(s)_NAME):" $($(s)_PORT) '$($(s)_PAGE)'))
	$(if $(ADDED_APPS),@printf '%-13s http://localhost:%s/\n' $(foreach a,$(ADDED_APPS),"$(call added_folder,$(a)):" $(call added_port,$(a))))
	@echo "OData V2:     http://localhost:$(PORT)/odata/v2/$(MODEL)/"
	@echo "OData V4:     http://localhost:$(PORT)/odata/v4/$(MODEL)/"

stop-compose:
	docker compose down

# Resets the draft sample to models/BooksSrv/data, on Docker. Deletes its database volume and
# every saved book (models/BooksSrv/README.md shows how to back them up).
# The app restarts too: its nginx looks up books-odata-server only at start.
reset-books:
ifeq ($(filter draft,$(SAMPLES)),)
	$(error The draft sample is off: add draft to COMPOSE_PROFILES in .env)
endif
	docker compose rm -sf books-fiori-app books-odata-server books-db
	@project=$$(docker compose config | sed -n 's/^name: //p'); \
	volume=$$(docker volume ls -q --filter label=com.docker.compose.project=$$project \
	  --filter label=com.docker.compose.volume=books-db-data); \
	if [ -n "$$volume" ]; then docker volume rm $$volume; fi
	@APP_BOOKS_PORT=$(APP_BOOKS_PORT) docker compose up -d --wait books-fiori-app
	@echo 'Draft sample: http://localhost:$(APP_BOOKS_PORT)/$(draft_PAGE), with the sample data'

# Puts the images into the cluster of the current kubectl context. overlays/local never
# pulls them.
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

# A rebuild keeps the image tags, so the Deployments are restarted to pick it up.
# po-odata-server gets longer to start, for large models.
k8s-deploy:
	$(MAKE) --no-print-directory k8s-images
	kubectl apply -k k8s/overlays/$(OVERLAY)
	kubectl -n $(NS) rollout restart deployment -l app.kubernetes.io/part-of=fiori-devstack
	kubectl -n $(NS) rollout status deployment/po-odata-server --timeout=360s
	kubectl -n $(NS) rollout status statefulset,deployment -l app.kubernetes.io/part-of=fiori-devstack --timeout=180s
	@if [ "$(OVERLAY)" = local ]; then \
	  echo "Launchpad:       kubectl -n $(NS) port-forward svc/fiori-launchpad $(LAUNCHPAD_PORT):8080, then http://localhost:$(LAUNCHPAD_PORT)/"; \
	  echo "Fiori PO app:    kubectl -n $(NS) port-forward svc/po-fiori-app $(APP_PORT):8080, then http://localhost:$(APP_PORT)/index.html"; \
	  echo "Fiori PO app V4: kubectl -n $(NS) port-forward svc/po-fiori-app-v4 $(APP_V4_PORT):8080, then http://localhost:$(APP_V4_PORT)/index.html"; \
	  $(if $(SAMPLES),printf '%-16s kubectl -n $(NS) port-forward svc/%s-fiori-app %s:8080$(comma) then http://localhost:%s/%s\n' \
	    $(foreach s,$(SAMPLES),"$($(s)_NAME):" $($(s)_PREFIX) $($(s)_PORT) $($(s)_PORT) '$($(s)_PAGE)');) \
	  $(if $(ADDED_APPS),printf '%-16s kubectl -n $(NS) port-forward svc/%s %s:8080$(comma) then http://localhost:%s/\n' \
	    $(foreach a,$(ADDED_APPS),"$(call added_folder,$(a)):" $(call added_service,$(a)) $(call added_port,$(a)) $(call added_port,$(a)));) \
	fi

# The stack on a local kind cluster, created once and reused. The apps are on localhost through
# k8s/kind-config.yml. GATEWAY=1 adds Envoy Gateway on localhost:8090.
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
	@echo "  Launchpad:       http://launchpad.localhost:8090/"
	@echo "  Fiori PO app:    http://poapp.localhost:8090/index.html"
	@echo "  Fiori PO app V4: http://poappv4.localhost:8090/index.html"
	$(if $(SAMPLES),@printf '  %-16s http://%sapp.localhost:8090/%s\n' $(foreach s,$(SAMPLES),"$($(s)_NAME):" $($(s)_PREFIX) '$($(s)_PAGE)'))
	$(if $(ADDED_APPS),@printf '  %-16s http://%s.localhost:8090/\n' $(foreach a,$(ADDED_APPS),"$(call added_folder,$(a)):" $(call added_folder,$(a))))
	@echo "  OData:           http://odata.localhost:8090/odata/v4/$(MODEL)/"
	@echo "Directly:"
	@echo "  Launchpad:       http://localhost:8084/"
	@echo "  Fiori PO app:    http://localhost:8080/index.html"
	@echo "  Fiori PO app V4: http://localhost:8081/index.html"
	$(if $(SAMPLES),@printf '  %-16s http://localhost:%s/%s\n' $(foreach s,$(SAMPLES),"$($(s)_NAME):" $($(s)_KIND_PORT) '$($(s)_PAGE)'))
	$(if $(ADDED_APPS),@printf '  %-16s http://localhost:%s/\n' $(foreach a,$(ADDED_APPS),"$(call added_folder,$(a)):" $(call added_port,$(a))))
else
	$(MAKE) --no-print-directory k8s-deploy OVERLAY=nodeport
	@echo "Launchpad:       http://localhost:8084/"
	@echo "Fiori PO app:    http://localhost:8080/index.html"
	@echo "Fiori PO app V4: http://localhost:8081/index.html"
	$(if $(SAMPLES),@printf '%-16s http://localhost:%s/%s\n' $(foreach s,$(SAMPLES),"$($(s)_NAME):" $($(s)_KIND_PORT) '$($(s)_PAGE)'))
	$(if $(ADDED_APPS),@printf '%-16s http://localhost:%s/\n' $(foreach a,$(ADDED_APPS),"$(call added_folder,$(a)):" $(call added_port,$(a))))
endif

k8s-down:
	kind delete cluster --name $(KIND_CLUSTER)

# Envoy Gateway and the Gateway API CRDs. Once per cluster.
k8s-gateway-controller:
	kubectl apply --server-side -f https://github.com/envoyproxy/gateway/releases/download/$(ENVOY_GATEWAY_VERSION)/install.yaml
	kubectl -n envoy-gateway-system wait deployment/envoy-gateway --for=condition=Available --timeout=5m

k8s-clean:
	kubectl delete -k k8s/overlays/$(OVERLAY) --ignore-not-found
# The OPA tests of every app that's on, against a running stack.
# GATEWAY=1 goes through the Gateway of make k8s-up GATEWAY=1.
ifdef GATEWAY
OPA_APPS := http://poapp.localhost:8090 http://poappv4.localhost:8090 \
	$(foreach s,$(SAMPLES),http://$($(s)_PREFIX)app.localhost:8090) \
	$(foreach a,$(ADDED_OPA),http://$(call added_folder,$(a)).localhost:8090)
else
OPA_APPS = http://localhost:$(APP_PORT) http://localhost:$(APP_V4_PORT) $(foreach s,$(SAMPLES),http://localhost:$($(s)_PORT)) \
	$(foreach a,$(ADDED_OPA),http://localhost:$(call added_port,$(a)))
endif
opa:
	npx --yes ui5-test-runner@$(UI5_TEST_RUNNER_VERSION) --ci \
	  $(foreach a,$(OPA_APPS),--url $(a)/test/integration/opaTests.qunit.html)

# Adds the Fiori app in frontend/$(APP) to the stack, as is: Compose, Kubernetes, the Gateway, CI
# and the launchpad's tiles (scripts/add-app.mjs). Gives the app a Dockerfile and nginx.conf if it
# has none. HOST_PORT picks its port on localhost, else it gets the next free one.
add-app:
	@test -n "$(APP)" || { echo "Usage: make add-app APP=<folder under frontend/> [HOST_PORT=<port>]"; exit 1; }
	@docker run --rm --user "$$(id -u):$$(id -g)" -v "$(CURDIR):/repo" -w /repo $(ADD_APP_NODE_IMAGE) \
	  node scripts/add-app.mjs "$(APP)" $(HOST_PORT)
