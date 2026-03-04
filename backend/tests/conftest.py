"""Pytest config — shared fixtures for backend tests."""
import pytest
from unittest.mock import MagicMock


@pytest.fixture
def mock_db():
    """Returns a MagicMock that behaves like a SQLAlchemy Session."""
    return MagicMock()


@pytest.fixture
def mock_openai_key():
    return "sk-test-key"
