"""Unit tests — Module 2: Normalizer (mocked OpenAI)"""
import json
import pytest
from unittest.mock import MagicMock, patch
from app.services.normalizer import normalize_address


def _mock_response(content: str):
    msg = MagicMock()
    msg.content = content
    choice = MagicMock()
    choice.message = msg
    resp = MagicMock()
    resp.choices = [choice]
    return resp


@patch("app.services.normalizer.OpenAI")
def test_normalization_returns_correct_fields(mock_openai_cls):
    valid_json = json.dumps({
        "adresse_normalisee": "12 Rue de la Paix",
        "code_postal": "75001",
        "ville": "Paris",
    })
    mock_openai_cls.return_value.chat.completions.create.return_value = _mock_response(valid_json)

    result = normalize_address("12 rue de Ia Paix", "75001", "Pariss", openai_key="sk-test")
    assert result.adresse_normalisee == "12 Rue de la Paix"
    assert result.code_postal == "75001"
    assert result.ville == "Paris"


@patch("app.services.normalizer.OpenAI")
def test_fallback_on_invalid_json(mock_openai_cls):
    """If LLM returns garbage, original values are preserved."""
    mock_openai_cls.return_value.chat.completions.create.return_value = _mock_response("Erreur inattendue")

    result = normalize_address("5 rue test", "13000", "Marseille", openai_key="sk-test")
    # Fallback to originals
    assert result.adresse_normalisee == "5 rue test"
    assert result.code_postal == "13000"
    assert result.ville == "Marseille"


@patch("app.services.normalizer.OpenAI")
def test_partial_json_uses_originals(mock_openai_cls):
    """Only supplied fields override; missing ones fall back to originals."""
    partial = json.dumps({"adresse_normalisee": "5 Rue Test"})
    mock_openai_cls.return_value.chat.completions.create.return_value = _mock_response(partial)

    result = normalize_address("5 rue test", "13000", "Marseille", openai_key="sk-test")
    assert result.adresse_normalisee == "5 Rue Test"
    assert result.code_postal == "13000"  # original preserved
