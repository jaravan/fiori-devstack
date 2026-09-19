.PHONY: start-odata dev-odata

start-odata:
	cd odata-server && yarn run start

dev-odata:
	cd odata-server && yarn run dev	