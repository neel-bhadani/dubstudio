"""Lazy model loading with explicit unload.

The whole reason this module exists: this machine has ~12GB of RAM and the
five pipeline stages together want more than that if their models are all
resident at once. So no stage holds a model past its own execution — the
runner calls `release()` between stages and we drop the references and
force a collection.
"""

import gc
import logging

log = logging.getLogger(__name__)

_cache: dict[str, object] = {}


def get(key: str, factory):
    """Return a cached model, building it via `factory` on first use."""
    if key not in _cache:
        log.info("loading model: %s", key)
        _cache[key] = factory()
    return _cache[key]


def release(*keys: str):
    """Drop the named models (or everything, if no keys given) and collect.

    Called between stages. Without this the pipeline OOMs on a 12GB box
    somewhere around the TTS stage.
    """
    targets = keys or tuple(_cache.keys())
    for key in targets:
        if _cache.pop(key, None) is not None:
            log.info("released model: %s", key)

    gc.collect()
    try:
        import torch

        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    except ImportError:
        pass


def resident() -> list[str]:
    return sorted(_cache.keys())
