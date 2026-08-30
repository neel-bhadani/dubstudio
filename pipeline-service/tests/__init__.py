"""Test package. Making this a package means `from .conftest import ...` works
and pytest puts `pipeline-service/` on the path, so `from pipeline import ...`
resolves the same way it does for the worker."""
