"""Unit tests — Module 1: OCR service (mocked OpenAI)"""
import json
import pytest
from unittest.mock import MagicMock, patch
from app.services.ocr_service import extract_from_image


def _mock_response(content: str):
    msg = MagicMock()
    msg.content = content
    choice = MagicMock()
    choice.message = msg
    resp = MagicMock()
    resp.choices = [choice]
    return resp


@patch("app.services.ocr_service.OpenAI")
def test_valid_json_extracted(mock_openai_cls):
    valid_json = json.dumps({
        "nom": "Jean Dupont",
        "adresse": "12 rue de la Paix",
        "code_postal": "75001",
        "ville": "Paris",
        "instructions": "Ne pas laisser en boîte aux lettres",
        "telephone": "0612345678",
    })
    mock_openai_cls.return_value.chat.completions.create.return_value = _mock_response(valid_json)

    result = extract_from_image(b"fake_image_bytes", openai_key="sk-test")
    assert result.nom == "Jean Dupont"
    assert result.code_postal == "75001"
    assert result.ville == "Paris"


@patch("app.services.ocr_service.OpenAI")
def test_invalid_code_postal_reset(mock_openai_cls):
    """OCR returning a bad postal code should result in empty string."""
    bad_json = json.dumps({
        "nom": "Marie Martin",
        "adresse": "5 avenue Foch",
        "code_postal": "abc12",  # invalid
        "ville": "Lyon",
        "instructions": "",
        "telephone": "",
    })
    mock_openai_cls.return_value.chat.completions.create.return_value = _mock_response(bad_json)

    result = extract_from_image(b"fake", openai_key="sk-test")
    assert result.code_postal == ""  # Should be reset


@patch("app.services.ocr_service.OpenAI")
def test_non_json_raises_value_error(mock_openai_cls):
    mock_openai_cls.return_value.chat.completions.create.return_value = _mock_response(
        "Voici les informations du bordereau..."
    )
    with pytest.raises(ValueError, match="not valid JSON"):
        extract_from_image(b"fake", openai_key="sk-test")


@patch("app.services.ocr_service.OpenAI")
def test_missing_fields_default_to_empty(mock_openai_cls):
    partial_json = json.dumps({"nom": "Test", "adresse": "1 rue A", "ville": "Nice"})
    mock_openai_cls.return_value.chat.completions.create.return_value = _mock_response(partial_json)

    result = extract_from_image(b"fake", openai_key="sk-test")
    assert result.code_postal == ""
    assert result.telephone == ""
    assert result.instructions == ""
