<div align="center">

# Nikki Concord

**Experimental OpenWrt port evaluating the Rust Concord core · Based on OpenWrt Nikki**

</div>

---

> [!IMPORTANT]
> ## Experimental Research Project
>
> This is a personal, independent research project created solely to evaluate the feasibility of running **Concord, a Rust-based networking core, on memory-constrained devices** such as OpenWrt routers, with particular attention to memory consumption, flash storage requirements, performance, and runtime stability.
>
> **Maintenance policy**
>
> - Upstream changes may be incorporated occasionally, primarily when significant architectural or technical changes warrant further study.
> - No regular updates, long-term maintenance, or continued compatibility are guaranteed.
> - Pull requests, feature requests, device-specific adaptations, and technical support are not accepted or provided.
> - This experiment may be discontinued or archived at any time without prior notice.
>
> **Disclaimer**
>
> This project is intended for technical research, learning, and experimental evaluation. It does not provide, operate, or endorse any proxy servers, subscription services, or third-party network services.
>
> All source code and prebuilt binaries are provided **“AS IS”**, without warranty of any kind, to the extent permitted by applicable law. Users are responsible for their own use of the software and for compliance with applicable laws and regulations.
>
> This project is independent of and is neither affiliated with nor endorsed by OpenWrt, OpenWrt Nikki, Concord, or Zashboard. All third-party components remain subject to their respective copyrights and licenses.

This package ports [OpenWrt Nikki](https://github.com/nikkinikki-org/OpenWrt-nikki)'s service scripts and LuCI UI into a separate namespace (**Services → Nikki Concord**, isolated UCI config and nftables table) bundled with the [Concord](https://github.com/concord-net/concord) core and [Zashboard](https://github.com/Zephyruso/zashboard) for side-by-side evaluation.

---

## What the experiment measures

This experiment explores how running the Rust-based Concord core affects resource usage and runtime behavior on OpenWrt routers with limited flash and RAM. On a Linksys E8450, it tracks unpacked file size and service memory use at idle, during a short concurrent workload, and after the load stops.

The comparison below records RSS, request completion, and throughput for both deployments under the same isolated workload. The figures reflect how each full deployment behaves under those conditions, including the effects of the core implementation and allocator settings. Long-term stability, CPU overhead, and maximum throughput are still untested in this comparison.

---

## Flash and memory usage in r27

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/benchmark-en-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="assets/benchmark-en-light.svg" />
  <img alt="Nikki Concord flash and memory footprint comparison" src="assets/benchmark-en-light.svg" width="100%" />
</picture>

**Daily observation on Linksys E8450**: Nikki Concord r27 used roughly **28–34 MiB RSS**; the chart's idle and peak figures come from an isolated ~50-second load test on OpenWrt 25.12.6.

<details>
<summary>View detailed numbers and benchmark conditions</summary>

| Metric | Original Nikki 1.26.2 + Mihomo v1.19.34 | Nikki Concord (r27) | Difference |
| :--- | ---: | ---: | ---: |
| **Flash** (uncompressed installed files) | **54.82 MiB** | **29.51 MiB** | **-25.31 MiB (-46.2%)** |
| **Memory** (combined service RSS) | Idle **46.58 MiB** · Peak **79.49 MiB** | Idle **16.23 MiB** · Peak **18.58 MiB** | Idle **-30.35 MiB** · Peak **-60.91 MiB** |

- **Setup**: Isolated network, 48 local SOCKS5 test nodes, 8 rule sets (120,290 rules), DNS Fake-IP + persistence + TUN enabled; ~20 new HTTPS requests/s (up to 32 concurrent, ~50 s, 1,000 requests with 0 failures at ~2.54 MiB/s). After 30 s idle: 79.50 MiB vs 18.55 MiB.

</details>

---

## Notes

See [Concord compatibility](https://github.com/concord-net/concord/blob/6c554b4e/docs/compatibility.md) for supported protocols and configuration fields.

- **LuCI languages**. Both interfaces follow the LuCI language setting. English is the default text. The package includes translations for Simplified Chinese, Traditional Chinese, Russian and German. Zashboard has its own language settings.
- **Core storage**. In modern LuCI, select the location beside the version numbers under App Config → Basic Config. In Classic, go to App Config → procd Config → General Config → Core storage. Flash runs the executable directly. RAM stores a compressed file on flash and extracts it into memory. Saving restarts a running service. A stopped service applies the setting at its next start. Switching works offline without reinstalling and temporarily requires space for both files. Packages initially use RAM unless built with `--direct-core`. UCI retains your saved choice across upgrades.
- **Tailscale (`mesh.tailscale`)**. Concord includes a native Rust implementation. Set `enable: true` under `mesh.tailscale` in your YAML profile, and optionally set `advertise-routes` / `advertise-exit-node` to share local subnets or exit routing once approved in the control server. No separate shared library or `LD_PRELOAD` is required. Upgrades remove legacy `libconcord_tsnet-*.so` files.
- **Mainland China IP bypass**. Enable IPv4 or IPv6 bypass under Proxy Config → Bypass. The service refreshes the CNIP and CNIPv6 lists daily at 03:00 router-local time by default (`0 3 * * *`, equivalent to 19:00 UTC the previous day for UTC+8) and atomically updates the live nftables sets. Upgrades preserve custom schedules. Stopping the service or disabling both toggles removes the cron job. To refresh manually, run `/etc/nikkic/scripts/cn-bypass.sh update`. In the default Fake-IP blacklist mode, the service preserves existing YAML domain filters. If Mainland China domains are not already filtered, it reuses a matching `rule-provider` or adds the locally seeded `nikkic-cn-domain` to `dns.fake-ip-filter`. Concord refreshes the list from `geosite/cn.mrs`. These domains resolve to real IPs so the bypass sets can match them.
- **Router-local proxying with custom firewall rules**. Nikki Concord reserves bit `0x40000000` of `ct mark` to bypass its own outbound connections under local TCP TPROXY and direct subscription retries under local TCP TPROXY or TUN. Direct subscription download processes use group ID `9913`. Other firewall rules should preserve this connection-mark bit and copy only their own bits between connection and packet marks. Other services should use their own group IDs.
- **Dashboard & Automatic Tiered Reload**: Non-loopback controllers require an API secret. Zashboard updates are checked for Concord compatibility, and a rejected update leaves the current dashboard in place. Reloads now automatically choose hot reload (nodes/subscriptions/groups/rules), atomic nftables update (firewall rules), route refresh (routing options), or a guarded full restart (TUN/controller/procd changes). Upgrading users who previously left legacy `fast_reload` disabled will also enter automatic mode by default; enable **Always Full Restart** (`option force_restart '1'`) if you want every reload to perform a full restart.

---

## Upstream projects and licenses

| Project | Role | Notes |
| :--- | :--- | :--- |
| [**OpenWrt Nikki**](https://github.com/nikkinikki-org/OpenWrt-nikki) | Service scripts and LuCI base | v1.26.2 source and license retained in this repo, with v1.27.0's TUN route-restore hotplug, nftables set flags, and sysupgrade cache-retention fixes adapted |
| [**Concord**](https://github.com/concord-net/concord) | Rust network core | Pinned revision and patches under `core/`; third-party licenses retained |
| [**Zashboard v3.30.0**](https://github.com/Zephyruso/zashboard/releases/tag/v3.30.0) | Bundled web dashboard | Original license and notices retained |
