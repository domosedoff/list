#!/usr/bin/env python3
"""Check the private runtime env-file path and allowlisted key names without logging values."""

from __future__ import annotations

import os
import re
import stat
import sys
from pathlib import Path

RUNTIME_ENV_FILE = Path("/home/leadbot/listvennitsa-site/shared/site-api.env")
BUILD_CONTEXT = Path("/home/leadbot/listvennitsa-site/current")
EXPECTED_UID = 1001
EXPECTED_GID = 1001
PRIVATE_DIRECTORY_MODE = 0o700
PRIVATE_FILE_MODE = 0o600
ALLOWED_KEYS = {
    "LIST_SITE_RETAIL_FEED_ENABLED",
    "LIST_SITE_CONTENT_FEED_ENABLED",
    "LIST_SITE_STOCK_VALIDATION_ENABLED",
    "LIST_SITE_API_CONTRACT_VERSION",
    "LIST_SITE_API_BASE_URL",
    "LIST_SITE_PUBLIC_ID",
    "LIST_SITE_ORIGIN",
    "LIST_SITE_MAX_FEED_AGE_SECONDS",
    "LIST_SITE_STOCK_VALIDATION_TOKEN",
    "LIST_SITE_CHECKOUT_ENABLED",
    "LIST_SITE_INTAKE_CONTRACT_ACK",
    "LIST_YML_GENERATED_IMAGE_APPROVALS",
    "LIST_SITE_CONSENT_POLICY_VERSION",
    "LIST_YANDEX_GEOCODER_KEY",
    "LIST_YANDEX_ROUTER_KEY",
    "LIST_DELIVERY_SIGNING_KEY",
    "LIST_SITE_WAREHOUSE_ESTIMATE_ENABLED",
    "LIST_SITE_WAREHOUSE_ESTIMATE_TOKEN",
    "LIST_YML_ENABLED",
    "LIST_YML_SHOP",
    "LIST_YML_COMPANY",
    "LIST_YML_UNIT_SKUS",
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
        name_with_spaces = key in {"LIST_YML_SHOP", "LIST_YML_COMPANY"}
        if (not separator or key not in ALLOWED_KEYS or key in values
                or value != value.strip()
                or any(char.isspace() and not (name_with_spaces and char == " ") for char in value)
                or any(char in value for char in "\x00\"'\\$#")):
            return False
        values[key] = value
    if values.get("LIST_SITE_CHECKOUT_ENABLED") not in (None, "false", "true"):
        return False
    if values.get("LIST_SITE_CHECKOUT_ENABLED") == "true":
        expected = ("site-publication-crm-catalog-mapping-20261126-r10@564e7e6f5a6bf350e17096e5fd068616887e295f1635068b5affc308d83b473c"
                    "@0d32a80ad6813c84d4547d530432fa252cb11e3b1af5408f81c6e7799786cf96"
                    "@7c18eba6f9698df54522e58ea32a5604b3904ce3b6b8f14c165c5ec787e0fea7")
        if (values.get("LIST_SITE_RETAIL_FEED_ENABLED") != "true"
                or values.get("LIST_SITE_INTAKE_CONTRACT_ACK") != expected
                or not re.fullmatch(r"[\w.-]{1,80}", values.get("LIST_SITE_CONSENT_POLICY_VERSION", ""), re.ASCII)):
            return False
    if values.get("LIST_YML_ENABLED") not in (None, "false", "true"):
        return False
    if values.get("LIST_YML_ENABLED") == "true":
        skus = values.get("LIST_YML_UNIT_SKUS", "").split(",")
        approvals = values.get("LIST_YML_GENERATED_IMAGE_APPROVALS", "")
        if approvals:
            entries = [entry.rsplit("=", 1) for entry in approvals.split(",")]
            if (any(len(entry) != 2 or entry[0] not in skus or not re.fullmatch(r"[0-9a-f]{64}", entry[1]) for entry in entries)
                    or len({entry[0] for entry in entries}) != len(entries)):
                return False
        if (values.get("LIST_SITE_RETAIL_FEED_ENABLED") != "true"
                or values.get("LIST_SITE_STOCK_VALIDATION_ENABLED") != "true"
                or not re.fullmatch(r"[A-Za-z0-9_-]{43}", values.get("LIST_SITE_STOCK_VALIDATION_TOKEN", ""))
                or not all(0 < len(values.get(key, "")) <= 200 for key in ("LIST_YML_SHOP", "LIST_YML_COMPANY"))
                or not 0 < len(skus) <= 300 or len(set(skus)) != len(skus)
                or not all(re.fullmatch(r"[A-Za-zА-Яа-я0-9.,/\\()\[\]=\-]{1,80}", sku) for sku in skus)):
            return False
    return True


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
