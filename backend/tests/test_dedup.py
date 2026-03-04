"""Unit tests — Module 3: Hash unique anti-doublon"""
import pytest
from app.services.dedup_service import compute_hash


def test_hash_determinism():
    """Same inputs must always produce the same hash."""
    h1 = compute_hash("Jean Dupont", "12 rue de la Paix", "75001", "Paris")
    h2 = compute_hash("Jean Dupont", "12 rue de la Paix", "75001", "Paris")
    assert h1 == h2


def test_hash_is_64_chars():
    h = compute_hash("Test", "1 rue Test", "13000", "Marseille")
    assert len(h) == 64


def test_hash_case_insensitive():
    """Minor case differences should collapse to same hash."""
    h1 = compute_hash("Jean Dupont", "12 Rue De La Paix", "75001", "PARIS")
    h2 = compute_hash("jean dupont", "12 rue de la paix", "75001", "paris")
    assert h1 == h2


def test_different_inputs_different_hash():
    h1 = compute_hash("Jean Dupont", "12 rue A", "75001", "Paris")
    h2 = compute_hash("Jean Dupont", "12 rue B", "75001", "Paris")
    assert h1 != h2
