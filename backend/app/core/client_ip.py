"""Resolve the address used for anonymous run limits at each HTTP hop."""

import os
from ipaddress import IPv6Address, ip_address

from fastapi import Request


def client_ip(request: Request) -> str:
    # Railway sets X-Real-IP at the public edge. Our gateway replaces it on
    # the private hop. A directly exposed local server must ignore it.
    peer = request.client.host if request.client else "unknown"
    if os.getenv("RAILWAY_ENVIRONMENT_ID") or os.getenv("CONVLENS_PRIVATE_WORKER") == "1":
        address = request.headers.get("x-real-ip", peer)
    else:
        address = peer
    try:
        ip = ip_address(address)
    except ValueError:
        return peer
    if isinstance(ip, IPv6Address) and ip.ipv4_mapped:
        return str(ip.ipv4_mapped)
    return str(ip)
