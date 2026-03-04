"""Unit tests — Module 5: Time window extraction (regex)"""
import pytest
from datetime import time
from app.services.time_window import extract_time_window


def test_default_window():
    start, end = extract_time_window("")
    assert start == time(8, 0)
    assert end == time(18, 0)


def test_pas_avant():
    start, end = extract_time_window("Livrer pas avant 15h")
    assert start == time(15, 0)
    assert end == time(18, 0)  # default end


def test_avant():
    start, end = extract_time_window("Livrer avant 12h svp")
    assert start == time(8, 0)  # default start
    assert end == time(12, 0)


def test_apres():
    start, end = extract_time_window("Déposer après 10h")
    assert start == time(10, 0)
    assert end == time(18, 0)


def test_entre():
    start, end = extract_time_window("Disponible entre 9h et 17h")
    assert start == time(9, 0)
    assert end == time(17, 0)


def test_de_a():
    start, end = extract_time_window("Livraison de 10h à 14h")
    assert start == time(10, 0)
    assert end == time(14, 0)


def test_case_insensitive():
    start, end = extract_time_window("PAS AVANT 15H")
    assert start == time(15, 0)


def test_no_instructions():
    start, end = extract_time_window(None)
    assert start == time(8, 0)
    assert end == time(18, 0)
