.PHONY: start-odata start-poapp dev-odata start-compose stop-compose k8s-images k8s-deploy k8s-gateway-controller k8s-clean

PORT ?= 3000
APP_PORT ?= 8080
APP_V4_PORT ?= 8081
# Folder under models/ to serve; also the service name (make k8s-deploy MODEL=YourSrv)
MODEL ?= PurchaseOrderSrv
# Kustomize overlay to deploy: local (port-forward to reach the apps), nodeport, or gateway
# (needs make k8s-gateway-controller once)
OVERLAY ?= local
ENVOY_GATEWAY_VERSION ?= v1.9.1
# Namespace the manifests deploy into (k8s/base/kustomization.yaml)
NS := fiori
# Tags must match docker-compose.yml and k8s/base/*-deployment.yml
IMAGES := po-odata-server:1.0.0 po-odata-model:1.0.0 po-fiori-app:1.0.0 po-fiori-app-v4:1.0.0
# Compose builds the server and apps; the model image is only used by Kubernetes
BUILD := docker compose build && docker build -q -t po-odata-model:1.0.0 --build-arg MODEL=$(MODEL) models
# minikube with containerd (its default runtime) has no Docker daemon for docker-env: build
# inside the cluster instead (BuildKit takes build args as opt=build-arg:NAME=value)
MINIKUBE_BUILD := minikube image build -t po-odata-server:1.0.0 odata-server \
	&& minikube image build -t po-fiori-app:1.0.0 frontend/poapp \
	&& minikube image build -t po-fiori-app-v4:1.0.0 frontend/poappv4 \
	&& minikube image build -t po-odata-model:1.0.0 --build-opt=opt=build-arg:MODEL=$(MODEL) models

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
	kubectl -n $(NS) rollout restart deployment/po-odata-server deployment/po-fiori-app deployment/po-fiori-app-v4
	kubectl -n $(NS) rollout status deployment/po-odata-server --timeout=360s
	kubectl -n $(NS) rollout status deployment/po-fiori-app --timeout=180s
	kubectl -n $(NS) rollout status deployment/po-fiori-app-v4 --timeout=180s
	@echo "Fiori PO app:    kubectl -n $(NS) port-forward svc/po-fiori-app $(APP_PORT):8080, then http://localhost:$(APP_PORT)/index.html"
	@echo "Fiori PO app V4: kubectl -n $(NS) port-forward svc/po-fiori-app-v4 $(APP_V4_PORT):8080, then http://localhost:$(APP_V4_PORT)/index.html"

# Envoy Gateway and the Gateway API CRDs, for OVERLAY=gateway. Once per cluster.
k8s-gateway-controller:
	kubectl apply --server-side -f https://github.com/envoyproxy/gateway/releases/download/$(ENVOY_GATEWAY_VERSION)/install.yaml
	kubectl -n envoy-gateway-system wait deployment/envoy-gateway --for=condition=Available --timeout=5m

k8s-clean:
	kubectl delete -k k8s/overlays/$(OVERLAY) --ignore-not-found