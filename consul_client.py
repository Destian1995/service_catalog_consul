"""
Consul API client — fetches real data from Consul clusters.
Adapts real Consul metadata to the internal format.

Includes TTL cache + background warm-up thread.
"""

import json
import logging
import time
import threading
import requests
import urllib3
from concurrent.futures import ThreadPoolExecutor, as_completed

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

DEFAULT_TIMEOUT = 10
CACHE_TTL = 60

log = logging.getLogger("consul_client")


# ── Thread-safe TTL cache ──

class _TTLCache:
    def __init__(self, ttl=CACHE_TTL):
        self._ttl = ttl
        self._data = {}
        self._lock = threading.Lock()

    def get(self, key):
        with self._lock:
            entry = self._data.get(key)
            if entry and time.monotonic() < entry[1]:
                return entry[0]
        return None

    def set(self, key, value):
        with self._lock:
            self._data[key] = (value, time.monotonic() + self._ttl)

    def clear(self):
        with self._lock:
            self._data.clear()


_cache = _TTLCache()


def _normalize_os(val):
    v = (val or "-").strip().lower()
    if v in ("win", "windows", "win32", "win64"):
        return "windows"
    if v in ("linux", "lin"):
        return "linux"
    return v


class ConsulClient:
    """Fetches data from one Consul datacenter."""

    def __init__(self, host, token="", scheme="https", verify_ssl=True, dc_name="", history_cluster=None):
        self.base_url = f"{scheme}://{host}"
        self.token = token
        self.verify = verify_ssl
        self.dc_name = dc_name
        self.history_cluster = history_cluster
        self.headers = {}
        if token:
            self.headers["X-Consul-Token"] = token
        log.info(f"[DC:{dc_name}] init {self.base_url} token={'YES' if token else 'NO'} ssl={verify_ssl}")

    def _get(self, path, params=None, *, include_headers=False):
        url = f"{self.base_url}/v1{path}"
        try:
            r = requests.get(url, headers=self.headers, params=params,
                             verify=self.verify, timeout=DEFAULT_TIMEOUT)
            log.debug(f"[DC:{self.dc_name}] {path} -> {r.status_code} ({len(r.content)}b)")
            r.raise_for_status()
            return (r.json(), r.headers) if include_headers else r.json()
        except requests.exceptions.SSLError as e:
            log.error(f"[DC:{self.dc_name}] SSL {url}: {e}")
        except requests.exceptions.ConnectionError as e:
            log.error(f"[DC:{self.dc_name}] CONN {url}: {e}")
        except requests.exceptions.Timeout:
            log.error(f"[DC:{self.dc_name}] TIMEOUT {url}")
        except requests.exceptions.HTTPError:
            log.error(f"[DC:{self.dc_name}] HTTP {r.status_code} {url}: {r.text[:200]}")
        except Exception as e:
            log.error(f"[DC:{self.dc_name}] ERR {url}: {type(e).__name__}: {e}")
        return None

    def _put(self, path, data):
        url = f"{self.base_url}/v1{path}"
        journal_key = None
        if path == "/catalog/deregister":
            from deregistration_journal import begin_command
            journal_key = begin_command(self.base_url, path, data)
        try:
            r = requests.put(url, headers=self.headers, json=data,
                             verify=self.verify, timeout=DEFAULT_TIMEOUT)
            if journal_key:
                from deregistration_journal import finish_command
                try:
                    finish_command(journal_key, r.status_code)
                except Exception as journal_error:
                    # The request already reached Consul. Do not report an accepted
                    # command as failed just because persisting its result failed.
                    log.error("Deregistration result journal unavailable: %s", type(journal_error).__name__)
            log.debug(f"[DC:{self.dc_name}] PUT {path} -> {r.status_code}")
            r.raise_for_status()
            return True
        except Exception as e:
            if journal_key and isinstance(e, requests.exceptions.RequestException) and not isinstance(e, requests.exceptions.HTTPError):
                from deregistration_journal import finish_command
                try:
                    finish_command(journal_key, error=True)
                except Exception as journal_error:
                    log.error("Deregistration result journal unavailable: %s", type(journal_error).__name__)
            log.error(f"[DC:{self.dc_name}] PUT ERR {url}: {e}")
            return False

    def update_node_meta(self, node_id, node_name, address, datacenter, meta):
        """Update node metadata via PUT /v1/catalog/register."""
        payload = {
            "ID": node_id,
            "Node": node_name,
            "Address": address,
            "Datacenter": datacenter,
            "NodeMeta": meta,
        }
        return self._put("/catalog/register", payload)

    def deregister_node(self, node_name, datacenter):
        """Deregister a node via PUT /v1/catalog/deregister."""
        payload = {"Node": node_name, "Datacenter": datacenter}
        return self._put("/catalog/deregister", payload)

    def get_nodes(self):
        checked_at = time.time()
        response = self._get("/catalog/nodes", include_headers=True)
        if response is None:
            return []
        raw, headers = response
        if not isinstance(raw, list):
            return []
        nodes = []
        for n in raw:
            meta = n.get("Meta") or {}
            nodes.append({
                "ID": n.get("ID", ""),
                "CreateIndex": n.get("CreateIndex", 0),
                "Node": n.get("Node", ""),
                "Address": n.get("Address", ""),
                "Datacenter": n.get("Datacenter", self.dc_name),
                "Meta": {
                    "os": _normalize_os(meta.get("system_operation_type") or meta.get("os") or "-"),
                    "cpu": meta.get("cpu", "-"),
                    "ram": meta.get("ram", "-"),
                    "disk": meta.get("disk", "-"),
                    "kernel": meta.get("kernel", "-"),
                    "environment": (meta.get("system_environment") or meta.get("environment") or "-").lower(),
                    "team": (meta.get("system_team") or meta.get("team") or "-").lower(),
                    "system_name": meta.get("system_name", "-"),
                    "system_owner": meta.get("system_owner", ""),
                    "system_role": meta.get("system_role", ""),
                    "system_service_type": meta.get("system_service_type", ""),
                    "consul_version": meta.get("consul-version", ""),
                },
                "TaggedAddresses": n.get("TaggedAddresses") or {},
                "_raw_meta": meta,
            })
        log.info(f"[DC:{self.dc_name}] {len(nodes)} nodes")
        if (self.history_cluster is not None
                and headers.get("X-Consul-Results-Filtered-By-ACLs", "").lower() != "true"
                and all(isinstance(n["Node"], str) and n["Node"].strip() for n in nodes)):
            from node_history import record_snapshot
            cluster_id, cluster_name = self.history_cluster
            source = json.dumps([cluster_id, self.base_url, self.dc_name])
            try:
                record_snapshot(source, cluster_name, nodes, checked_at)
            except Exception:
                log.exception("Node disappearance history unavailable")
        from node_registrations import observe_nodes
        try:
            return observe_nodes(nodes, f"{self.base_url}|{self.dc_name}")
        except Exception:
            log.exception("Node registration history unavailable")
            return nodes

    def get_node_services(self, node_name):
        raw = self._get(f"/catalog/node/{node_name}")
        if not raw:
            return {"services": [], "node": None}
        services = []
        for svc_id, svc in (raw.get("Services") or {}).items():
            services.append({
                "ID": svc.get("ID", svc_id),
                "Service": svc.get("Service", ""),
                "Tags": svc.get("Tags") or [],
                "Port": svc.get("Port", 0),
                "Meta": svc.get("Meta") or {},
            })
        return {"services": services, "node_raw": raw.get("Node")}

    def get_health_checks(self, node_name):
        raw = self._get(f"/health/node/{node_name}")
        if not raw:
            return []
        return [{
            "Node": c.get("Node", node_name),
            "CheckID": c.get("CheckID", ""),
            "Name": c.get("Name", ""),
            "Status": c.get("Status", "passing"),
            "Output": c.get("Output", ""),
            "ServiceID": c.get("ServiceID", ""),
            "ServiceName": c.get("ServiceName", ""),
            "Type": c.get("Type", ""),
        } for c in raw]

    def get_services_catalog(self):
        """GET /v1/catalog/services — returns {name: [tags]} — 1 request per DC."""
        return self._get("/catalog/services") or {}

    def get_service_health(self, service_name):
        return self._get(f"/health/service/{service_name}") or []

    def test_connectivity(self):
        url = f"{self.base_url}/v1/status/leader"
        try:
            r = requests.get(url, headers=self.headers, verify=self.verify, timeout=5)
            return {"ok": r.ok, "status": r.status_code, "leader": r.text.strip(), "url": self.base_url}
        except Exception as e:
            return {"ok": False, "error": str(e), "url": self.base_url}


class ConsulAggregator:
    """Aggregates data from multiple Consul DCs."""

    def __init__(self, config):
        self.config = config
        self.clients = []
        for cluster_id, cluster in config.get("clusters", {}).items():
            for dc in cluster.get("datacenters", []):
                self.clients.append(ConsulClient(
                    host=dc["host"], token=dc.get("token", ""),
                    scheme=dc.get("scheme", "https"),
                    verify_ssl=dc.get("verify_ssl", True),
                    dc_name=dc.get("name", ""),
                    history_cluster=(cluster_id, cluster.get("name") or cluster_id),
                ))
        log.info(f"Aggregator: {len(self.clients)} DCs")

    def get_all_nodes(self):
        cached = _cache.get("all_nodes")
        if cached is not None:
            return cached
        all_nodes = []
        t0 = time.monotonic()
        with ThreadPoolExecutor(max_workers=10) as pool:
            futures = {pool.submit(c.get_nodes): c for c in self.clients}
            for f in as_completed(futures):
                try:
                    nodes = f.result()
                    if nodes:
                        all_nodes.extend(nodes)
                except Exception as e:
                    log.error(f"get_all_nodes exception: {e}")
        elapsed = time.monotonic() - t0
        log.info(f"Fetched {len(all_nodes)} nodes in {elapsed:.1f}s")
        _cache.set("all_nodes", all_nodes)
        return all_nodes

    def update_node_meta_field(self, node_name, field, value):
        """Find node across DCs and update a single metadata field."""
        for client in self.clients:
            nodes = client.get_nodes()
            node = next((n for n in nodes if n["Node"] == node_name), None)
            if node:
                raw_meta = dict(node.get("_raw_meta") or {})
                raw_meta[field] = value
                return client.update_node_meta(
                    node["ID"], node["Node"], node["Address"],
                    node["Datacenter"], raw_meta
                )
        return False

    def deregister_node(self, node_name):
        """Find node across DCs and deregister it from Consul catalog."""
        for client in self.clients:
            nodes = client.get_nodes()
            node = next((n for n in nodes if n["Node"] == node_name), None)
            if node:
                ok = client.deregister_node(node["Node"], node["Datacenter"])
                if ok:
                    _cache.clear()
                return ok
        return False

    def get_node_detail(self, node_name):
        cache_key = f"node_detail:{node_name}"
        cached = _cache.get(cache_key)
        if cached is not None:
            return cached
        for client in self.clients:
            data = client.get_node_services(node_name)
            if data["services"]:
                checks = client.get_health_checks(node_name)
                result = {"services": data["services"], "checks": checks}
                _cache.set(cache_key, result)
                return result
        return {"services": [], "checks": []}

    def get_all_services(self):
        """Service list with instance counts from /catalog/service/:name."""
        cached = _cache.get("all_services")
        if cached is not None:
            return cached

        seen = {}
        t0 = time.monotonic()
        # Step 1: get service names + tags from catalog (1 req per DC)
        with ThreadPoolExecutor(max_workers=10) as pool:
            futures = {pool.submit(c.get_services_catalog): c for c in self.clients}
            for f in as_completed(futures):
                try:
                    catalog = f.result()
                    for svc_name, tags in catalog.items():
                        if svc_name not in seen:
                            seen[svc_name] = {"name": svc_name, "tags": set(), "instances": 0, "ports": set()}
                        seen[svc_name]["tags"].update(tags or [])
                except Exception as e:
                    log.error(f"get_all_services catalog: {e}")

        # Step 2: count instances via /catalog/service/:name (1 req per service, parallel)
        def _count_svc(svc_name):
            total = 0
            ports = set()
            nodes_set = set()
            for client in self.clients:
                raw = client._get(f"/catalog/service/{svc_name}")
                if raw:
                    for entry in raw:
                        node = entry.get("Node", "")
                        if node not in nodes_set:
                            nodes_set.add(node)
                            total += 1
                        p = entry.get("ServicePort", 0)
                        if p:
                            ports.add(p)
            return svc_name, total, ports

        with ThreadPoolExecutor(max_workers=20) as pool:
            futures = [pool.submit(_count_svc, name) for name in seen]
            for f in as_completed(futures):
                try:
                    name, count, ports = f.result()
                    seen[name]["instances"] = count
                    seen[name]["ports"].update(ports)
                except Exception:
                    pass

        result = sorted([
            {"name": d["name"], "tags": sorted(d["tags"]), "instances": d["instances"], "ports": sorted(d["ports"])}
            for d in seen.values()
        ], key=lambda x: x["name"])
        elapsed = time.monotonic() - t0
        log.info(f"Fetched {len(result)} services in {elapsed:.1f}s")
        _cache.set("all_services", result)
        return result

    def get_service_detail(self, service_name):
        """Get nodes for a service via /catalog/service/:name, then fetch node details."""
        cache_key = f"svc_detail:{service_name}"
        cached = _cache.get(cache_key)
        if cached is not None:
            return cached

        # Step 1: find which nodes have this service
        target_nodes = set()
        for client in self.clients:
            raw = client._get(f"/catalog/service/{service_name}")
            if raw:
                for entry in raw:
                    target_nodes.add(entry.get("Node", ""))

        if not target_nodes:
            return []

        # Step 2: get node details only for those nodes (cached per node)
        all_nodes = self.get_all_nodes()
        node_map = {n["Node"]: n for n in all_nodes}

        instances = []
        for node_name in target_nodes:
            node = node_map.get(node_name)
            if not node:
                continue
            detail = self.get_node_detail(node_name)
            if not detail:
                continue
            for svc in detail.get("services", []):
                if svc["Service"] == service_name:
                    svc_checks = [c for c in detail.get("checks", [])
                                  if c.get("ServiceName") == service_name or c.get("ServiceID") == svc.get("ID")]
                    status = "passing"
                    for c in svc_checks:
                        if c.get("Status") == "critical": status = "critical"
                        elif c.get("Status") == "warning" and status != "critical": status = "warning"
                    instances.append({
                        "service": svc, "node": node,
                        "checks": svc_checks, "status": status,
                    })
        _cache.set(cache_key, instances)
        return instances

    def get_datacenters(self):
        return sorted({c.dc_name for c in self.clients})

    def test_all(self):
        results = []
        with ThreadPoolExecutor(max_workers=10) as pool:
            futures = {pool.submit(c.test_connectivity): c for c in self.clients}
            for f in as_completed(futures):
                client = futures[f]
                res = f.result()
                res["dc"] = client.dc_name
                results.append(res)
        return results


# ── Background cache warmer ──

_warmer_started = False
_warmer_lock = threading.Lock()


def start_cache_warmer(config_loader):
    """Start a background thread that pre-warms cache every CACHE_TTL seconds.
    config_loader is a callable returning current config dict."""
    global _warmer_started
    with _warmer_lock:
        if _warmer_started:
            return
        _warmer_started = True

    def _warm(method):
        time.sleep(2)  # let app start
        while True:
            try:
                cfg = config_loader()
                if cfg.get("mode") == "live":
                    t0 = time.monotonic()
                    agg = ConsulAggregator(cfg)
                    getattr(agg, method)()
                    elapsed = time.monotonic() - t0
                    log.info("[Warmer] %s refreshed in %.1fs", method, elapsed)
            except Exception as e:
                log.error(f"[Warmer] Error: {e}")
            time.sleep(CACHE_TTL)

    # A slow service scan must not delay collection of node snapshots.
    for label, method in (("nodes", "get_all_nodes"), ("services", "get_all_services")):
        threading.Thread(target=_warm, args=(method,), daemon=True, name=f"cache-warmer-{label}").start()
    log.info("[Warmer] Background cache warmer started")
