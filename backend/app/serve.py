"""Start Uvicorn on both Railway private IPv6 and IPv4 when binding to ::."""

import os
import socket

import uvicorn


def main():
    host = os.getenv("HOST", "0.0.0.0")
    port = int(os.getenv("PORT", "8000"))
    if host == "::":
        with socket.create_server((host, port), family=socket.AF_INET6, dualstack_ipv6=True) as listener:
            uvicorn.Server(uvicorn.Config("app.main:app")).run(sockets=[listener])
    else:
        uvicorn.run("app.main:app", host=host, port=port)


if __name__ == "__main__":
    main()
