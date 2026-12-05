#!/usr/bin/env python3
"""Check the private runtime env-file path and allowlisted key names without logging values."""

from __future__ import annotations

import os
import re
import stat
import sys
from pathlib import Path
from urllib.parse import urlsplit

RUNTIME_ENV_FILE = Path("/home/leadbot/listvennitsa-site/shared/site-api.env")
BUILD_CONTEXT = Path("/home/leadbot/listvennitsa-site/current")
EXPECTED_UID = 1001
EXPECTED_GID = 1001
PRIVATE_DIRECTORY_MODE = 0o700
PRIVATE_FILE_MODE = 0o600
ALLOWED_KEYS = {
    "LIST_SITE_RETAIL_FEED_ENABLED",
    "LIST_SITE_STOCK_VALIDATION_ENABLED",
    "LIST_SITE_API_CONTRACT_VERSION",
    "LIST_SITE_API_BASE_URL",
    "LIST_SITE_PUBLIC_ID",
    "LIST_SITE_DELIVERY_QUOTE_ENABLED",
    "LIST_SITE_DELIVERY_DISPATCH_LAT",
    "LIST_SITE_DELIVERY_DISPATCH_LON",
    "LIST_SITE_YANDEX_GEOCODER_KEY",
    "LIST_SITE_YANDEX_ROUTING_KEY",
    "LIST_SITE_ORIGIN",
    "LIST_SITE_MAX_FEED_AGE_SECONDS",
    "LIST_SITE_STOCK_VALIDATION_TOKEN",
}


def _safe_environment_names(content: bytes) -> bool:
    try:
        lines = content.decode("utf-8", errors="strict").splitlines()
    except UnicodeDecodeError:
        return False

    values: dict[str, str] = {}
    for line in lines:
        if not line or line.startswith("#"):
            continue
        key, separator, value = line.partition("=")
        if (not separator or key not in ALLOWED_KEYS or key in values
                or value != value.strip() or any(char.isspace() for char in value)
                or any(char in value for char in "\x00\"'\\$#")):
            return False
        values[key] = value
    return _safe_delivery_config(values)


def _safe_delivery_config(values: dict[str, str]) -> bool:
    enabled = values.get("LIST_SITE_DELIVERY_QUOTE_ENABLED", "false")
    if enabled not in ("true", "false"):
        return False

    geocoder = values.get("LIST_SITE_YANDEX_GEOCODER_KEY", "")
    routing = values.get("LIST_SITE_YANDEX_ROUTING_KEY", "")
    lat = values.get("LIST_SITE_DELIVERY_DISPATCH_LAT", "")
    lon = values.get("LIST_SITE_DELIVERY_DISPATCH_LON", "")
    if any(key and not re.fullmatch(r"[A-Za-z0-9_-]{8,128}", key) for key in (geocoder, routing)):
        return False
    for coordinate, limit in ((lat, 90), (lon, 180)):
        if coordinate and (not re.fullmatch(r"-?[0-9]{1,3}(?:\.[0-9]{1,16})?", coordinate)
                           or abs(float(coordinate)) > limit):
            return False

    if enabled == "false":
        return True
    if not all((geocoder, routing, lat, lon)) or (float(lat) == 0 and float(lon) == 0):
        return False
    origin = values.get("LIST_SITE_ORIGIN", "")
    if not re.fullmatch(r"https://[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::[1-9][0-9]{0,4})?", origin):
        return False
    try:
        return urlsplit(origin).port != 443
    except ValueError:
        return False


def inspect_runtime_env_file(
    path: Path = RUNTIME_ENV_FILE,
    build_context: Path = BUILD_CONTEXT,
    expected_uid: int = EXPECTED_UID,
    expected_gid: int = EXPECTED_GID,
) -> str:
    if not path.is_absolute():
        return "unsafe"
    try:
        if os.path.commonpath((str(path), str(build_context))) == str(build_context):
            return "unsafe"
    except ValueError:
        return "unsafe"

    chain = list(reversed(path.parents))
    chain.append(path)
    for component in chain:
        try:
            metadata = os.lstat(component)
        except FileNotFoundError:
            return "absent"
        except OSError:
            return "unsafe"

        if stat.S_ISLNK(metadata.st_mode):
            return "unsafe"
        if component == path:
            if (not stat.S_ISREG(metadata.st_mode) or metadata.st_uid != expected_uid
                    or metadata.st_gid != expected_gid or stat.S_IMODE(metadata.st_mode) != PRIVATE_FILE_MODE):
                return "unsafe"
            try:
                flags = os.O_RDONLY | getattr(os, "O_CLOEXEC", 0) | getattr(os, "O_NOFOLLOW", 0)
                descriptor = os.open(path, flags)
            except OSError:
                return "unsafe"
            try:
                opened = os.fstat(descriptor)
                if ((opened.st_dev, opened.st_ino) != (metadata.st_dev, metadata.st_ino)
                        or not stat.S_ISREG(opened.st_mode) or opened.st_uid != expected_uid
                        or opened.st_gid != expected_gid or stat.S_IMODE(opened.st_mode) != PRIVATE_FILE_MODE):
                    return "unsafe"
                with os.fdopen(descriptor, "rb", closefd=False) as stream:
                    content = stream.read(16 * 1024 + 1)
                    if len(content) > 16 * 1024 or not _safe_environment_names(content):
                        return "unsafe"
            finally:
                os.close(descriptor)
            return "ready"

        if not stat.S_ISDIR(metadata.st_mode):
            return "unsafe"
        if component == path.parent and (metadata.st_uid != expected_uid or metadata.st_gid != expected_gid
                                        or stat.S_IMODE(metadata.st_mode) != PRIVATE_DIRECTORY_MODE):
            return "unsafe"
    return "unsafe"


def main() -> int:
    status = inspect_runtime_env_file()
    if status == "ready":
        print("site_runtime_env=ready")
        return 0
    if status == "absent":
        print("site_runtime_env=absent; integrations_disabled")
        return 0
    print("site_runtime_env=unsafe")
    return 1


if __name__ == "__main__":
    sys.exit(main())
