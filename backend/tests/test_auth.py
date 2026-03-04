"""Unit tests — Module 8: Auth (JWT + password)"""
import pytest
from app.middleware.auth import hash_password, verify_password, create_access_token
import uuid


def test_password_hashing():
    plain = "securepassword123"
    hashed = hash_password(plain)
    assert hashed != plain
    assert verify_password(plain, hashed)


def test_wrong_password_fails():
    hashed = hash_password("correct")
    assert not verify_password("wrong", hashed)


def test_token_creation():
    uid = uuid.uuid4()
    tid = uuid.uuid4()
    token = create_access_token(uid, tid, "admin")
    assert isinstance(token, str)
    assert len(token) > 50


def test_token_is_jwt_format():
    uid = uuid.uuid4()
    tid = uuid.uuid4()
    token = create_access_token(uid, tid, "livreur")
    parts = token.split(".")
    assert len(parts) == 3  # header.payload.signature
