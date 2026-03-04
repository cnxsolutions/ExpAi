"""
Module 3 — Hash Unique Anti-Doublon
Input: colis fields
Output: SHA256 hash string

La contrainte UNIQUE est dans la DB (tenant_id, hash_colis).
Ce module fournit uniquement la fonction de hashing.
"""

import hashlib


def compute_hash(nom: str, adresse: str, code_postal: str, ville: str) -> str:
    """
    Computes a deterministic SHA256 hash for deduplication.
    
    Normalization: lowercase + strip to handle minor OCR variations
    that may slip through the normalizer.
    
    Returns:
        64-char hex string
    """
    raw = "|".join([
        nom.lower().strip(),
        adresse.lower().strip(),
        code_postal.strip(),
        ville.lower().strip(),
    ])
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()
